package io.github.snownumb.codeopolis.analysis

import io.github.snownumb.codeopolis.domain.CloneRefusal
import io.github.snownumb.codeopolis.domain.Content
import io.github.snownumb.codeopolis.domain.FileChange
import io.github.snownumb.codeopolis.domain.FileSource
import io.github.snownumb.codeopolis.domain.HistoryRefused
import io.github.snownumb.codeopolis.domain.Limit
import io.github.snownumb.codeopolis.domain.SourceStep
import org.eclipse.jgit.diff.RawText
import org.eclipse.jgit.lib.Constants
import org.eclipse.jgit.lib.FileMode
import org.eclipse.jgit.lib.ObjectId
import org.eclipse.jgit.lib.ObjectReader
import org.eclipse.jgit.lib.Repository
import org.eclipse.jgit.revwalk.RevCommit
import org.eclipse.jgit.revwalk.RevTree
import org.eclipse.jgit.revwalk.RevWalk
import org.eclipse.jgit.treewalk.EmptyTreeIterator
import org.eclipse.jgit.treewalk.TreeWalk
import org.eclipse.jgit.treewalk.filter.TreeFilter
import java.time.Clock
import java.time.DateTimeException
import java.time.Instant

data class SourceSettings(
    val maxCountedBytes: Long,
    val renameLimit: Int,
    val maxStepEntries: Int,
    val maxPathLength: Int,
    val maxPathBytes: Long,
    val maxTreeBytes: Long,
)

// Лента первых родителей из клона: по шагу на коммит, с числом строк изменённых файлов
class GitFileSource(
    private val repository: Repository,
    private val settings: SourceSettings,
    private val deadline: Instant,
    private val clock: Clock,
) : FileSource {
    // Лениво: отказ по сроку должен прийти из разбора, а не из конструктора
    private val chain: List<RevCommit> by lazy { firstParents() }

    override val length: Int get() = chain.size

    override fun history(
        wanted: (String) -> Boolean,
        consume: (SourceStep) -> Unit,
    ) {
        repository.newObjectReader().use { reader ->
            // Отдельный обход: ему нужны тела коммитов, и он отпускает их по одному
            RevWalk(reader).use { bodies ->
                var previous: RevTree? = null
                for (commit in chain) {
                    checkDeadline()
                    val changes = changes(reader, previous, commit.tree, wanted)
                    consume(SourceStep(committedAt(bodies, commit), emptyList(), changes, false))
                    previous = commit.tree
                }
            }
        }
    }

    // commitTime хранится в Int и после 2038 года переполняется
    private fun committedAt(
        bodies: RevWalk,
        commit: RevCommit,
    ): Long {
        val body = bodies.parseCommit(commit)
        return try {
            body.committerIdent?.whenAsInstant?.epochSecond ?: commit.commitTime.toLong()
        } catch (_: DateTimeException) {
            // Дату задаёт автор коммита: вне диапазона Instant она считается будущей
            Long.MAX_VALUE
        } finally {
            body.disposeBody()
        }
    }

    private fun firstParents(): List<RevCommit> {
        val head = repository.resolve(Constants.HEAD) ?: return emptyList()
        return RevWalk(repository).use { walk ->
            // Иначе тексты всех коммитов цепочки остаются в памяти
            walk.isRetainBody = false
            walk.setFirstParent(true)
            walk.markStart(walk.parseCommit(head))
            // RevSort.REVERSE обошёл бы всю цепочку до первого коммита и мимо проверки срока
            buildList {
                for (commit in walk) {
                    checkDeadline()
                    add(commit)
                }
            }.asReversed()
        }
    }

    // Обход ручной: рекурсивный TreeWalk проходит папки внутри next(), и срок с пределом их не видят
    // DiffFormatter не годится: отмену он превращает в пустой список изменений
    private fun changes(
        reader: ObjectReader,
        before: RevTree?,
        after: RevTree,
        wanted: (String) -> Boolean,
    ): List<FileChange> =
        TreeWalk(reader).use { walk ->
            // Обход держит в памяти деревья всех открытых уровней: по элементу на уровень
            val open = mutableListOf<Long>()
            var openBytes = 0L

            fun hold(bytes: Long) {
                openBytes += bytes
                if (openBytes > settings.maxTreeBytes) refuse(CloneRefusal.TooLarge(Limit.SIZE))
                open += bytes
            }

            // Размер спрашивается до загрузки дерева
            hold(listOfNotNull(before, after).sumOf { treeSize(reader, it) })
            if (before == null) walk.addTree(EmptyTreeIterator()) else walk.addTree(before)
            walk.addTree(after)
            walk.filter = TreeFilter.ANY_DIFF

            val changes = mutableListOf<FileChange>()
            var entries = 0
            var pathBytes = 0L
            while (walk.next()) {
                checkDeadline()
                if (++entries > settings.maxStepEntries) refuse(CloneRefusal.TooLarge(Limit.EVENTS))
                // Длина проверяется до декодирования: длинное имя папки повторяется в каждом пути под ней
                if (walk.pathLength > settings.maxPathLength) refuse(CloneRefusal.TooLarge(Limit.PATH_LENGTH))
                while (open.size > walk.depth + 1) openBytes -= open.removeAt(open.lastIndex)
                if (walk.isSubtree) {
                    // Путь-образец внутри папки: правила lock-файлов и суффиксов имя "_" не задевают
                    if (wanted("${walk.pathString}/_")) {
                        hold((0..1).filter { isTree(walk.getRawMode(it)) }.sumOf { treeSize(reader, walk.getObjectId(it)) })
                        walk.enterSubtree()
                    }
                } else {
                    val change = change(reader, walk, wanted) ?: continue
                    pathBytes += walk.pathLength
                    // Переименование несёт старый и новый путь, отсюда двойной запас
                    if (pathBytes > 2 * settings.maxPathBytes) refuse(CloneRefusal.TooLarge(Limit.PATHS_LENGTH))
                    changes += change
                }
            }
            changes
        }

    private fun treeSize(
        reader: ObjectReader,
        id: ObjectId,
    ) = reader.getObjectSize(id, Constants.OBJ_TREE)

    private fun isTree(mode: Int) = mode and FileMode.TYPE_MASK == FileMode.TYPE_TREE

    private fun change(
        reader: ObjectReader,
        walk: TreeWalk,
        wanted: (String) -> Boolean,
    ): FileChange? {
        val existed = isFile(walk.getRawMode(0))
        val exists = isFile(walk.getRawMode(1))
        if (!existed && !exists) return null
        val path = walk.pathString
        if (!wanted(path)) return null
        if (!exists) return FileChange.Removed(path)
        // Сюда с тем же содержимым попадает смена одних прав
        if (existed && walk.idEqual(0, 1)) return null

        val content = content(reader, walk.getObjectId(1))
        return if (existed) FileChange.Modified(path, content) else FileChange.Added(path, content)
    }

    // Симлинк и сабмодуль зданиями не являются
    private fun isFile(mode: Int) = mode and FileMode.TYPE_MASK == FileMode.TYPE_FILE

    private fun content(
        reader: ObjectReader,
        id: ObjectId,
    ): Content {
        // Блоб ниже порога потоковой выдачи и любую дельту JGit разворачивает целиком уже при открытии
        if (reader.getObjectSize(id, Constants.OBJ_BLOB) > 4 * settings.maxCountedBytes) return Content.Uncounted
        val blob = reader.open(id, Constants.OBJ_BLOB)
        // Двоичность смотрится раньше предела строк: двоичный файл остаётся помеченным двоичным
        if (blob.openStream().use { RawText.isBinary(it) }) return Content.Binary
        if (blob.size > settings.maxCountedBytes) return Content.Uncounted

        val bytes = blob.getCachedBytes(Int.MAX_VALUE)
        // RawText.size() не подходит: нулевой байт за пределами проверки свёл бы файл к одной строке
        val ended = bytes.count { it == '\n'.code.toByte() }
        val tail = if (bytes.isNotEmpty() && bytes.last() != '\n'.code.toByte()) 1 else 0
        return Content.Lines(ended + tail)
    }

    private fun checkDeadline() {
        if (!clock.instant().isBefore(deadline)) refuse(CloneRefusal.Timeout)
    }

    private fun refuse(reason: CloneRefusal): Nothing = throw HistoryRefused(reason)
}
