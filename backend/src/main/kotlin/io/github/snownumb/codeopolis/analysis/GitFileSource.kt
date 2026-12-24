package io.github.snownumb.codeopolis.analysis

import io.github.snownumb.codeopolis.domain.CloneRefusal
import io.github.snownumb.codeopolis.domain.Content
import io.github.snownumb.codeopolis.domain.FileChange
import io.github.snownumb.codeopolis.domain.FileSource
import io.github.snownumb.codeopolis.domain.HistoryRefused
import io.github.snownumb.codeopolis.domain.Limit
import io.github.snownumb.codeopolis.domain.SourceStep
import org.eclipse.jgit.diff.DiffEntry
import org.eclipse.jgit.diff.DiffEntry.ChangeType
import org.eclipse.jgit.diff.RawText
import org.eclipse.jgit.lib.Constants
import org.eclipse.jgit.lib.EmptyProgressMonitor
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
    val maxSimilarityBytes: Int,
    val maxStepEntries: Int,
    val maxPathLength: Int,
    val maxPathBytes: Long,
    val maxTreeBytes: Long,
    val maxAuthors: Int,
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

    private val pairing = RenamePairing(settings.renameLimit, settings.maxSimilarityBytes)

    // Поиск переименований спрашивает о сроке сам: он может идти дольше всего шага
    private val monitor =
        object : EmptyProgressMonitor() {
            override fun isCancelled() = expired()
        }

    private class StepChanges(
        val changes: List<FileChange>,
        val renamesIncomplete: Boolean,
    )

    override fun history(
        wanted: (String) -> Boolean,
        consume: (SourceStep) -> Unit,
    ) {
        repository.newObjectReader().use { reader ->
            // Отдельный обход: ему нужны тела коммитов, и он отпускает их по одному
            RevWalk(reader).use { bodies ->
                StepAuthors(repository, chain, deadline, clock, settings.maxAuthors).use { authors ->
                    var previous: RevTree? = null
                    chain.forEachIndexed { index, commit ->
                        checkDeadline()
                        val step = step(reader, previous, commit.tree, wanted)
                        // Спрашиваются у каждого коммита, даже без файлов: иначе его ветка перешла бы следующему шагу
                        val people = authors.of(index)
                        consume(SourceStep(committedAt(bodies, commit), people, step.changes, step.renamesIncomplete))
                        previous = commit.tree
                    }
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

    private fun step(
        reader: ObjectReader,
        before: RevTree?,
        after: RevTree,
        wanted: (String) -> Boolean,
    ): StepChanges {
        val changes = mutableListOf<FileChange>()
        val unpaired = mutableListOf<DiffEntry>()
        scan(reader, before, after, wanted, changes, unpaired)

        val paired = pairing.pair(unpaired, reader, monitor)
        for (entry in paired.entries) {
            checkDeadline()
            changes +=
                when (entry.changeType) {
                    ChangeType.DELETE -> FileChange.Removed(entry.oldPath)
                    ChangeType.RENAME -> renamed(reader, entry)
                    else -> FileChange.Added(entry.newPath, content(reader, entry.newId.toObjectId()))
                }
        }
        // Пары приходят не в порядке обхода
        changes.sortBy { pathOf(it) }
        return StepChanges(changes, paired.incomplete)
    }

    private fun renamed(
        reader: ObjectReader,
        entry: DiffEntry,
    ) = FileChange.Renamed(
        entry.oldPath,
        entry.newPath,
        if (entry.oldId == entry.newId) null else content(reader, entry.newId.toObjectId()),
    )

    private fun pathOf(change: FileChange) =
        when (change) {
            is FileChange.Added -> change.path
            is FileChange.Modified -> change.path
            is FileChange.Renamed -> change.to
            is FileChange.Removed -> change.path
        }

    // Обход ручной: рекурсивный TreeWalk проходит папки внутри next(), и срок с пределом их не видят
    // DiffFormatter не годится: отмену он превращает в пустой список изменений
    private fun scan(
        reader: ObjectReader,
        before: RevTree?,
        after: RevTree,
        wanted: (String) -> Boolean,
        changes: MutableList<FileChange>,
        unpaired: MutableList<DiffEntry>,
    ) {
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
                    if (!collect(reader, walk, wanted, changes, unpaired)) continue
                    pathBytes += walk.pathLength
                    // Переименование несёт старый и новый путь, отсюда двойной запас
                    if (pathBytes > 2 * settings.maxPathBytes) refuse(CloneRefusal.TooLarge(Limit.PATHS_LENGTH))
                }
            }
        }
    }

    private fun treeSize(
        reader: ObjectReader,
        id: ObjectId,
    ) = reader.getObjectSize(id, Constants.OBJ_TREE)

    private fun isTree(mode: Int) = mode and FileMode.TYPE_MASK == FileMode.TYPE_TREE

    // Добавления и удаления ждут поиска переименований: содержимое переехавшего читать незачем
    private fun collect(
        reader: ObjectReader,
        walk: TreeWalk,
        wanted: (String) -> Boolean,
        changes: MutableList<FileChange>,
        unpaired: MutableList<DiffEntry>,
    ): Boolean {
        val existed = isFile(walk.getRawMode(0))
        val exists = isFile(walk.getRawMode(1))
        if (!existed && !exists) return false
        val path = walk.pathString
        if (!wanted(path)) return false
        // Сюда с тем же содержимым попадает смена одних прав
        if (existed && exists && walk.idEqual(0, 1)) return false

        when {
            !exists -> unpaired += removedEntry(path, walk.getObjectId(0))
            !existed -> unpaired += addedEntry(path, walk.getObjectId(1))
            else -> changes += FileChange.Modified(path, content(reader, walk.getObjectId(1)))
        }
        return true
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

    private fun expired() = !clock.instant().isBefore(deadline)

    private fun checkDeadline() {
        if (expired()) refuse(CloneRefusal.Timeout)
    }

    private fun refuse(reason: CloneRefusal): Nothing = throw HistoryRefused(reason)
}
