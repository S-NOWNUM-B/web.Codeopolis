package io.github.snownumb.codeopolis.analysis

import org.eclipse.jgit.api.Git
import org.eclipse.jgit.dircache.DirCache
import org.eclipse.jgit.dircache.DirCacheEntry
import org.eclipse.jgit.lib.CommitBuilder
import org.eclipse.jgit.lib.Constants
import org.eclipse.jgit.lib.FileMode
import org.eclipse.jgit.lib.ObjectId
import org.eclipse.jgit.lib.ObjectInserter
import org.eclipse.jgit.lib.PersonIdent
import org.eclipse.jgit.lib.Repository
import org.eclipse.jgit.lib.TreeFormatter
import java.nio.file.Path
import java.time.Instant
import java.time.ZoneOffset

// Собирает историю прямо из объектов: так доступны симлинки, сабмодули, любые имена и даты
class SampleRepository(
    directory: Path,
) : AutoCloseable {
    class Entry(
        val mode: FileMode,
        val id: ObjectId,
    )

    private val git =
        Git
            .init()
            .setDirectory(directory.toFile())
            .setBare(true)
            .setInitialBranch("trunk")
            .call()

    val repository: Repository get() = git.repository

    override fun close() = git.close()

    fun file(
        text: String,
        mode: FileMode = FileMode.REGULAR_FILE,
    ) = Entry(mode, blob(text.encodeToByteArray()))

    fun blob(bytes: ByteArray): ObjectId = insert { it.insert(Constants.OBJ_BLOB, bytes) }

    // Записи добавляются в переданном порядке: он должен совпадать с порядком Git
    fun tree(entries: List<Pair<ByteArray, Entry>>): ObjectId =
        insert { inserter ->
            val formatter = TreeFormatter()
            entries.forEach { (name, entry) -> formatter.append(name, entry.mode, entry.id) }
            inserter.insert(formatter)
        }

    // Каждый коммит становится головой основной ветки: последний вызов задаёт вершину
    fun commit(
        files: Map<String, Entry>,
        vararg parents: ObjectId,
        time: Long = 0,
        name: String = "Автор",
        email: String = "author@example.test",
        message: String = "commit",
    ): ObjectId {
        val tree =
            insert { inserter ->
                val cache = DirCache.newInCore()
                val builder = cache.builder()
                files.forEach { (path, entry) ->
                    builder.add(
                        DirCacheEntry(path).apply {
                            fileMode = entry.mode
                            setObjectId(entry.id)
                        },
                    )
                }
                builder.finish()
                cache.writeTree(inserter)
            }
        return commitTree(tree, *parents, time = time, name = name, email = email, message = message)
    }

    fun commitTree(
        tree: ObjectId,
        vararg parents: ObjectId,
        time: Long = 0,
        name: String = "Автор",
        email: String = "author@example.test",
        message: String = "commit",
    ): ObjectId {
        val author = PersonIdent(name, email, Instant.ofEpochSecond(time), ZoneOffset.UTC)
        val id =
            insert { inserter ->
                val commit = CommitBuilder()
                commit.setTreeId(tree)
                commit.setParentIds(*parents)
                commit.author = author
                commit.committer = author
                commit.message = message
                inserter.insert(commit)
            }
        repository.updateRef("refs/heads/trunk").apply { setNewObjectId(id) }.forceUpdate()
        return id
    }

    // Дату вне допустимого диапазона PersonIdent не запишет, поэтому коммит собирается текстом
    fun commitDated(
        tree: ObjectId,
        date: String,
    ) {
        val person = "a <author@example.test> $date"
        val raw = "tree ${tree.name}\nauthor $person\ncommitter $person\n\ncommit"
        val id = insert { it.insert(Constants.OBJ_COMMIT, raw.encodeToByteArray()) }
        repository.updateRef("refs/heads/trunk").apply { setNewObjectId(id) }.forceUpdate()
    }

    // Коммит без разбора PersonIdent: так доступны строка автора с любой датой
    fun commitRaw(text: String): ObjectId {
        val id = insert { it.insert(Constants.OBJ_COMMIT, text.encodeToByteArray()) }
        repository.updateRef("refs/heads/trunk").apply { setNewObjectId(id) }.forceUpdate()
        return id
    }

    private fun insert(write: (ObjectInserter) -> ObjectId): ObjectId =
        repository.newObjectInserter().use { inserter -> write(inserter).also { inserter.flush() } }
}
