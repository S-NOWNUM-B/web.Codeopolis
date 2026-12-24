package io.github.snownumb.codeopolis.analysis

import io.github.snownumb.codeopolis.domain.CloneRefusal
import io.github.snownumb.codeopolis.domain.HistoryRefused
import org.eclipse.jgit.diff.DiffEntry
import org.eclipse.jgit.diff.DiffEntry.ChangeType
import org.eclipse.jgit.lib.EmptyProgressMonitor
import org.eclipse.jgit.lib.NullProgressMonitor
import org.eclipse.jgit.lib.ProgressMonitor
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertThrows
import org.junit.jupiter.api.Assertions.assertTimeoutPreemptively
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.io.TempDir
import java.nio.file.Path
import java.time.Duration

class RenamePairingTest {
    @TempDir
    lateinit var root: Path

    private lateinit var sample: SampleRepository

    @BeforeEach
    fun create() {
        sample = SampleRepository(root)
    }

    @AfterEach
    fun close() = sample.close()

    private fun added(
        path: String,
        text: String,
    ) = addedEntry(path, sample.file(text).id)

    private fun removed(
        path: String,
        text: String,
    ) = removedEntry(path, sample.file(text).id)

    private fun pair(
        entries: List<DiffEntry>,
        limit: Int = 1000,
        monitor: ProgressMonitor = NullProgressMonitor.INSTANCE,
        bigFileThreshold: Int = 1_000_000,
    ) = sample.repository.newObjectReader().use { RenamePairing(limit, bigFileThreshold).pair(entries, it, monitor) }

    private fun describe(paired: Paired) =
        paired.entries
            .map {
                when (it.changeType) {
                    ChangeType.ADD -> "+${it.newPath}"
                    ChangeType.DELETE -> "-${it.oldPath}"
                    else -> "${it.changeType} ${it.oldPath} > ${it.newPath}"
                }
            }.sorted()

    // Двадцать своих строк: правка одной оставляет сходство выше порога
    private fun body(name: String) = (1..20).joinToString("") { "$name строка $it\n" }

    @Test
    fun `перенос папки без правок распознаётся целиком`() {
        val names = listOf("a", "b", "c")
        val entries =
            names.map { removed("old/$it", body(it)) } + names.map { added("new/$it", body(it)) }
        val expected = names.map { "RENAME old/$it > new/$it" }

        for (limit in listOf(1000, 1)) {
            val paired = pair(entries, limit)
            assertEquals(expected, describe(paired))
            assertFalse(paired.incomplete)
        }
    }

    @Test
    fun `два одинаковых LICENSE уходят по одному в ближайший путь`() {
        val entries =
            listOf(removed("a/LICENSE", "mit"), removed("b/LICENSE", "mit")) +
                listOf(added("c/a/LICENSE", "mit"), added("c/b/LICENSE", "mit"))

        assertEquals(
            listOf("RENAME a/LICENSE > c/a/LICENSE", "RENAME b/LICENSE > c/b/LICENSE"),
            describe(pair(entries)),
        )
    }

    @Test
    fun `окончание пути важнее порядка путей`() {
        // По порядку путей a ушёл бы в c/b, а b в d/a
        val entries =
            listOf(removed("a/LICENSE", "mit"), removed("b/LICENSE", "mit")) +
                listOf(added("c/b/LICENSE", "mit"), added("d/a/LICENSE", "mit"), added("e/x", "mit"))

        assertEquals(
            listOf("+e/x", "RENAME a/LICENSE > d/a/LICENSE", "RENAME b/LICENSE > c/b/LICENSE"),
            describe(pair(entries)),
        )
    }

    @Test
    fun `пустые файлы не спариваются`() {
        val entries = listOf(removed("a", ""), added("b", ""))

        assertEquals(listOf("+b", "-a"), describe(pair(entries)))
    }

    @Test
    fun `копия удалённого файла это добавление`() {
        val exact = listOf(removed("a", "x\n"), added("b", "x\n"), added("c", "x\n"))
        assertEquals(listOf("+c", "RENAME a > b"), describe(pair(exact)))

        val similar =
            listOf(removed("a", body("a")), added("b", body("a") + "1\n"), added("c", body("a") + body("c").take(100)))
        assertEquals(listOf("+c", "RENAME a > b"), describe(pair(similar)))
    }

    @Test
    fun `переименование с малой правкой по сходству`() {
        val entries = listOf(removed("a", body("a")), added("b", body("a") + "ещё\n"))

        assertEquals(listOf("RENAME a > b"), describe(pair(entries)))
    }

    @Test
    fun `переписанный файл это снос и постройка`() {
        val entries = listOf(removed("a", body("a")), added("b", body("b")))

        assertEquals(listOf("+b", "-a"), describe(pair(entries)))
    }

    @Test
    fun `файл больше порога по сходству не читается`() {
        val edited = listOf(removed("a", body("a")), added("b", body("a") + "ещё\n"))
        assertEquals(listOf("+b", "-a"), describe(pair(edited, bigFileThreshold = 100)))

        val moved = listOf(removed("a", body("a")), added("b", body("a")))
        assertEquals(listOf("RENAME a > b"), describe(pair(moved, bigFileThreshold = 100)))
    }

    @Test
    fun `сверх предела шаг помечен, следующий шаг нет`() {
        val pairing = RenamePairing(1)
        val over =
            listOf(removed("a", body("a")), removed("b", body("b"))) +
                listOf(added("c", body("a") + "1\n"), added("d", body("b") + "1\n"))
        val within = listOf(removed("a", body("a")), added("c", body("a") + "1\n"))

        sample.repository.newObjectReader().use { reader ->
            val first = pairing.pair(over, reader, NullProgressMonitor.INSTANCE)
            val second = pairing.pair(within, reader, NullProgressMonitor.INSTANCE)

            assertTrue(first.incomplete)
            assertEquals(listOf("+c", "+d", "-a", "-b"), describe(first))
            assertFalse(second.incomplete)
            assertEquals(listOf("RENAME a > c"), describe(second))
        }
    }

    @Test
    fun `отменённый поиск бросает HistoryRefused(Timeout)`() {
        val cancelled =
            object : EmptyProgressMonitor() {
                override fun isCancelled() = true
            }
        val exact = listOf(removed("a", "x"), added("b", "x"))
        val similar = listOf(removed("a", body("a")), added("b", body("a") + "1\n"))

        for (entries in listOf(exact, similar)) {
            val refusal = assertThrows(HistoryRefused::class.java) { pair(entries, monitor = cancelled) }
            assertEquals(CloneRefusal.Timeout, refusal.reason)
        }
    }

    @Test
    fun `двадцать тысяч одинаковых файлов переносится`() {
        val id = sample.file("x").id
        val numbers = 1..20_000
        val entries =
            numbers.map { removedEntry("old/d$it/f", id) } + numbers.map { addedEntry("new/d$it/f", id) }

        assertTimeoutPreemptively(Duration.ofSeconds(10)) {
            val paired = pair(entries)
            assertEquals(20_000, paired.entries.size)
            assertTrue(paired.entries.all { it.changeType == ChangeType.RENAME && it.oldPath.drop(3) == it.newPath.drop(3) })
        }
    }
}
