package io.github.snownumb.codeopolis.analysis

import io.github.snownumb.codeopolis.domain.CloneRefusal
import io.github.snownumb.codeopolis.domain.HistoryRefused
import org.eclipse.jgit.api.errors.CanceledException
import org.eclipse.jgit.diff.DiffConfig
import org.eclipse.jgit.diff.DiffEntry
import org.eclipse.jgit.diff.DiffEntry.ChangeType
import org.eclipse.jgit.diff.RenameDetector
import org.eclipse.jgit.lib.AbbreviatedObjectId
import org.eclipse.jgit.lib.Config
import org.eclipse.jgit.lib.Constants
import org.eclipse.jgit.lib.FileMode
import org.eclipse.jgit.lib.ObjectId
import org.eclipse.jgit.lib.ObjectReader
import org.eclipse.jgit.lib.ProgressMonitor
import java.util.PriorityQueue

data class Paired(
    val entries: List<DiffEntry>,
    val incomplete: Boolean,
)

// Фабрики DiffEntry пакетные, а его scan обходит деревья без наших пределов
private class Entry(
    type: ChangeType,
    from: String,
    to: String,
    before: ObjectId,
    after: ObjectId,
) : DiffEntry() {
    init {
        changeType = type
        oldPath = from
        newPath = to
        oldId = AbbreviatedObjectId.fromObjectId(before)
        newId = AbbreviatedObjectId.fromObjectId(after)
        oldMode = if (type == ChangeType.ADD) FileMode.MISSING else FileMode.REGULAR_FILE
        newMode = if (type == ChangeType.DELETE) FileMode.MISSING else FileMode.REGULAR_FILE
    }
}

fun addedEntry(
    path: String,
    id: ObjectId,
): DiffEntry = Entry(ChangeType.ADD, DiffEntry.DEV_NULL, path, ObjectId.zeroId(), id)

fun removedEntry(
    path: String,
    id: ObjectId,
): DiffEntry = Entry(ChangeType.DELETE, path, DiffEntry.DEV_NULL, id, ObjectId.zeroId())

// Переименования одного шага: точные пары своим кодом, остаток по сходству
class RenamePairing(
    private val renameLimit: Int,
    // Хеширование JGit на подобранном содержимом квадратично, а отмену он проверяет только между парами
    private val bigFileThreshold: Int = 512 * 1024,
) {
    init {
        // Ноль у JGit означает поиск без предела
        require(renameLimit > 0)
    }

    fun pair(
        entries: List<DiffEntry>,
        reader: ObjectReader,
        monitor: ProgressMonitor,
    ): Paired {
        // Пустые файлы одинаковы все, и пара среди них случайна
        val (candidates, passed) = entries.partition { isCandidate(it) }
        val result = passed.toMutableList()
        val left = pairExact(candidates, result, monitor)
        if (left.none { it.changeType == ChangeType.ADD } || left.none { it.changeType == ChangeType.DELETE }) {
            return Paired(result + left, false)
        }

        // Новый на каждый шаг: признак превышения предела сам не сбрасывается
        val detector = RenameDetector(reader, Config().get(DiffConfig.KEY))
        detector.renameScore = RENAME_SCORE
        detector.renameLimit = renameLimit
        detector.bigFileThreshold = bigFileThreshold
        detector.addAll(left)
        val found =
            try {
                detector.compute(monitor)
            } catch (_: CanceledException) {
                timeout()
            }
        // Копия это новое здание: источник уже ушёл в переименование
        found.mapTo(result) { if (it.changeType == ChangeType.COPY) addedEntry(it.newPath, it.newId.toObjectId()) else it }
        return Paired(result, detector.isOverRenameLimit)
    }

    private fun isCandidate(entry: DiffEntry) =
        when (entry.changeType) {
            ChangeType.ADD -> entry.newId.toObjectId() != Constants.EMPTY_BLOB_ID
            ChangeType.DELETE -> entry.oldId.toObjectId() != Constants.EMPTY_BLOB_ID
            else -> false
        }

    // RenameDetector здесь не годится: он жаден по порядку и строит матрицу всех пар одинаковых файлов
    private fun pairExact(
        entries: List<DiffEntry>,
        pairs: MutableList<DiffEntry>,
        monitor: ProgressMonitor,
    ): List<DiffEntry> =
        entries
            .groupBy { if (it.changeType == ChangeType.DELETE) it.oldId else it.newId }
            .values
            .flatMap { group -> pairByPathEnd(group, pairs, monitor) }

    private class Item(
        val entry: DiffEntry,
    ) {
        val removed = entry.changeType == ChangeType.DELETE
        val path: String = if (removed) entry.oldPath else entry.newPath

        // Части пути с конца: после сортировки общие окончания оказываются рядом
        val key = path.split('/').asReversed().joinToString("") { "$it$END" }
        val depth = key.count { it == END }
    }

    private class Node(
        val depth: Int,
    ) {
        var removed = queue()
        var added = queue()

        fun add(item: Item) {
            (if (item.removed) removed else added).add(item)
        }

        // Меньшая очередь переливается в большую, иначе глубокая цепочка папок стоит квадрат
        fun absorb(child: Node) {
            removed = merge(removed, child.removed)
            added = merge(added, child.added)
        }

        private fun queue() = PriorityQueue<Item>(1) { left, right -> left.path.compareTo(right.path) }

        private fun merge(
            left: PriorityQueue<Item>,
            right: PriorityQueue<Item>,
        ) = if (left.size < right.size) right.apply { addAll(left) } else left.apply { addAll(right) }
    }

    // Стек повторяет дерево окончаний: узел спаривает своё раньше родителя, то есть с длинным окончанием
    private fun pairByPathEnd(
        group: List<DiffEntry>,
        pairs: MutableList<DiffEntry>,
        monitor: ProgressMonitor,
    ): List<DiffEntry> {
        if (group.all { it.changeType == group.first().changeType }) return group

        val stack = mutableListOf(Node(0))

        fun match(node: Node) {
            while (node.removed.isNotEmpty() && node.added.isNotEmpty()) {
                if (monitor.isCancelled) timeout()
                val from = node.removed.poll()
                val to = node.added.poll()
                pairs += Entry(ChangeType.RENAME, from.path, to.path, from.entry.oldId.toObjectId(), to.entry.newId.toObjectId())
            }
        }

        fun collapse(depth: Int) {
            while (stack.last().depth > depth) {
                if (monitor.isCancelled) timeout()
                val node = stack.removeAt(stack.lastIndex)
                match(node)
                if (stack.last().depth < depth) stack += Node(depth)
                stack.last().absorb(node)
            }
        }

        var previous = ""
        for (item in group.map(::Item).sortedBy { it.key }) {
            collapse(previous.commonPrefixWith(item.key).count { it == END })
            if (stack.last().depth < item.depth) stack += Node(item.depth)
            stack.last().add(item)
            previous = item.key
        }
        collapse(0)
        val root = stack.single()
        match(root)
        return (root.removed + root.added).map { it.entry }
    }

    private fun timeout(): Nothing = throw HistoryRefused(CloneRefusal.Timeout)

    private companion object {
        const val RENAME_SCORE = 50

        // NUL в именах Git не бывает
        const val END = '\u0000'
    }
}
