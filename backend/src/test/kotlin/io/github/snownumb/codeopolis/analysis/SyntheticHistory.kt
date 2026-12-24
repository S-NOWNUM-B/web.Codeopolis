package io.github.snownumb.codeopolis.analysis

import org.eclipse.jgit.internal.storage.file.FileRepository
import org.eclipse.jgit.lib.CommitBuilder
import org.eclipse.jgit.lib.Constants
import org.eclipse.jgit.lib.FileMode
import org.eclipse.jgit.lib.ObjectId
import org.eclipse.jgit.lib.ObjectInserter
import org.eclipse.jgit.lib.PersonIdent
import org.eclipse.jgit.lib.TreeFormatter
import org.eclipse.jgit.storage.file.FileRepositoryBuilder
import java.nio.file.Path
import java.time.Instant
import java.time.ZoneOffset
import java.util.TreeMap
import kotlin.random.Random

// Форма синтетической истории: линейная лента, каждый сотый коммит переносит папку
data class HistoryShape(
    val commits: Int,
    val changes: Int,
    // Сколько из изменений коммита это переезд файла с правкой
    val renames: Int,
    // Файлы по несколько килобайт с правками отдельных строк, иначе короткие и переписываются целиком
    val realContent: Boolean,
)

// Пишет объекты в один pack напрямую: деревья держатся в памяти, рабочей копии и индекса нет
class SyntheticHistory(
    private val shape: HistoryShape,
) {
    private class Source(
        val id: Int,
        var folder: Int,
        var name: String,
        var lines: Array<String>,
        var blob: ObjectId = ObjectId.zeroId(),
    )

    private class Folder(
        val index: Int,
    ) {
        var moves = 0
        var name = "module$index"
        val files = TreeMap<String, ObjectId>()
        var tree: ObjectId? = null
    }

    private val random = Random(1)
    private val folders = List(FOLDERS) { Folder(it) }
    private val files = mutableListOf<Source>()

    fun write(directory: Path) {
        val repository = FileRepositoryBuilder().setGitDir(directory.toFile()).setBare().build() as FileRepository
        repository.use {
            repository.create(true)
            var head: ObjectId? = null
            repository.objectDatabase.newPackInserter().use { inserter ->
                repeat(shape.commits) { number ->
                    if (number == 0) {
                        repeat(FILES) { create(inserter, it) }
                    } else {
                        change(inserter, number)
                    }
                    head = commit(inserter, number, head)
                }
                inserter.flush()
            }
            repository.updateRef(Constants.HEAD).link("refs/heads/trunk")
            repository.updateRef("refs/heads/trunk").apply { setNewObjectId(head) }.forceUpdate()
        }
    }

    private fun create(
        inserter: ObjectInserter,
        id: Int,
    ) {
        val lines =
            if (shape.realContent) {
                Array(REAL_LINES) { line(id, it) }
            } else {
                Array(1 + id % SHORT_LINES) { "line" }
            }
        val file = Source(id, id % FOLDERS, "file$id.kt", lines)
        files += file
        save(inserter, file, 0)
    }

    private fun change(
        inserter: ObjectInserter,
        number: Int,
    ) {
        val moved = if (number % MOVE_EVERY == 0) folders[(number / MOVE_EVERY) % FOLDERS] else null
        if (moved != null) {
            moved.name = "module${moved.index}-${++moved.moves}"
            if (shape.realContent) files.filter { it.folder == moved.index }.forEach { edit(inserter, it, number) }
        }

        val chosen = LinkedHashSet<Source>()
        while (chosen.size < shape.changes) {
            val file = files[random.nextInt(files.size)]
            // Файлы переезжающей папки не трогаются: иначе вместо чистого переноса получилась бы правка
            if (file.folder != moved?.index) chosen += file
        }
        chosen.forEachIndexed { position, file ->
            if (position < shape.renames) {
                folders[file.folder].let {
                    it.files.remove(file.name)
                    it.tree = null
                }
                file.folder = random.nextInt(FOLDERS)
                file.name = "file${file.id}-$number.kt"
            }
            edit(inserter, file, number)
        }
    }

    private fun edit(
        inserter: ObjectInserter,
        file: Source,
        number: Int,
    ) {
        if (shape.realContent) {
            repeat(EDITED_LINES) { file.lines[random.nextInt(file.lines.size)] = line(file.id, number) }
        } else {
            file.lines = Array(1 + random.nextInt(SHORT_LINES)) { "line" }
        }
        save(inserter, file, number)
    }

    private fun line(
        id: Int,
        salt: Int,
    ) = "    val value_${id}_$salt = \"${random.nextLong().toULong().toString(16)}\""

    private fun save(
        inserter: ObjectInserter,
        file: Source,
        revision: Int,
    ) {
        val text = file.lines.joinToString("\n", prefix = "// file ${file.id} rev $revision\n", postfix = "\n")
        file.blob = inserter.insert(Constants.OBJ_BLOB, text.encodeToByteArray())
        folders[file.folder].let {
            it.files[file.name] = file.blob
            it.tree = null
        }
    }

    private fun commit(
        inserter: ObjectInserter,
        number: Int,
        parent: ObjectId?,
    ): ObjectId {
        val root = TreeFormatter()
        // Git сравнивает имя папки с косой чертой на конце: module1-1 идёт раньше module1
        folders.sortedBy { "${it.name}/" }.forEach { folder ->
            val tree =
                folder.tree
                    ?: TreeFormatter()
                        .also { formatter -> folder.files.forEach { (name, id) -> formatter.append(name, FileMode.REGULAR_FILE, id) } }
                        .let { inserter.insert(it) }
                        .also { folder.tree = it }
            root.append(folder.name, FileMode.TREE, tree)
        }
        val person =
            PersonIdent(
                "Author ${number % AUTHORS}",
                "author${number % AUTHORS}@example.test",
                Instant.ofEpochSecond(START + number * 600L),
                ZoneOffset.UTC,
            )
        val commit = CommitBuilder()
        commit.setTreeId(inserter.insert(root))
        parent?.let { commit.setParentId(it) }
        commit.author = person
        commit.committer = person
        commit.message = "commit $number"
        return inserter.insert(commit)
    }

    companion object {
        const val FILES = 2_000
        private const val FOLDERS = 20
        private const val MOVE_EVERY = 100
        private const val AUTHORS = 30
        private const val SHORT_LINES = 40
        private const val REAL_LINES = 100
        private const val EDITED_LINES = 3
        private const val START = 1_600_000_000L
    }
}
