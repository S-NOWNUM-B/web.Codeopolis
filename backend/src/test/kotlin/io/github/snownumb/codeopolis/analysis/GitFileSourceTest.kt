package io.github.snownumb.codeopolis.analysis

import io.github.snownumb.codeopolis.domain.CloneRefusal
import io.github.snownumb.codeopolis.domain.Content
import io.github.snownumb.codeopolis.domain.CountedPaths
import io.github.snownumb.codeopolis.domain.FileChange.Added
import io.github.snownumb.codeopolis.domain.FileChange.Modified
import io.github.snownumb.codeopolis.domain.FileChange.Removed
import io.github.snownumb.codeopolis.domain.FileChange.Renamed
import io.github.snownumb.codeopolis.domain.HistoryRefused
import io.github.snownumb.codeopolis.domain.Limit
import io.github.snownumb.codeopolis.domain.Person
import io.github.snownumb.codeopolis.domain.SourceStep
import org.eclipse.jgit.lib.FileMode
import org.eclipse.jgit.lib.ObjectId
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertThrows
import org.junit.jupiter.api.Assertions.assertTimeoutPreemptively
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.io.TempDir
import java.nio.file.Path
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.ZoneId
import java.time.ZoneOffset

class GitFileSourceTest {
    @TempDir
    lateinit var root: Path

    private lateinit var sample: SampleRepository
    private val settings =
        SourceSettings(
            maxCountedBytes = 100_000,
            renameLimit = 1000,
            maxSimilarityBytes = 100_000,
            maxStepEntries = 1000,
            maxPathLength = 1000,
            maxPathBytes = 100_000,
            maxTreeBytes = 100_000,
            maxAuthors = 100,
        )

    @BeforeEach
    fun create() {
        sample = SampleRepository(root)
    }

    @AfterEach
    fun close() = sample.close()

    private fun source(
        settings: SourceSettings = this.settings,
        deadline: Instant = Instant.MAX,
        clock: Clock = Clock.systemUTC(),
    ) = GitFileSource(sample.repository, settings, deadline, clock)

    private fun GitFileSource.steps(): List<SourceStep> = buildList { history(CountedPaths::isCounted) { add(it) } }

    private fun changes() = source().steps().map { it.changes }

    private fun file(text: String) = sample.file(text)

    private fun lines(count: Int) = Content.Lines(count)

    private fun assertRefused(
        reason: CloneRefusal,
        source: GitFileSource,
    ) {
        assertTimeoutPreemptively(Duration.ofSeconds(20)) {
            val refusal = assertThrows(HistoryRefused::class.java) { source.steps() }
            assertEquals(reason, refusal.reason)
        }
    }

    @Test
    fun `идёт по первым родителям от корня`() {
        val first = sample.commit(mapOf("a" to file("1\n"), "src/b" to file("2\n")))
        val sideOne = sample.commit(mapOf("a" to file("1\n"), "src/b" to file("2\n"), "c" to file("3\n")), first)
        val sideTwo = sample.commit(mapOf("a" to file("1\n"), "src/b" to file("2\n"), "c" to file("3\n4\n")), sideOne)
        sample.commit(mapOf("a" to file("1\n"), "src/b" to file("2\n"), "c" to file("3\n4\n")), first, sideTwo)

        val source = source()

        assertEquals(2, source.length)
        assertEquals(
            listOf(
                listOf(Added("a", lines(1)), Added("src/b", lines(1))),
                listOf(Added("c", lines(2))),
            ),
            source.steps().map { it.changes },
        )
    }

    @Test
    fun `авторы шага берутся из влитой ветки, шаг без файлов их не теряет`() {
        val files = mapOf("a" to file("1"))
        val first = sample.commit(files, name = "А", email = "a@x")
        val side = sample.commit(files, first, name = "Б", email = "b@x")
        sample.commit(files, first, side, name = "М", email = "m@x")

        assertEquals(listOf(listOf(Person("А", "a@x")), listOf(Person("Б", "b@x"))), source().steps().map { it.authors })
    }

    @Test
    fun `предел людей шага берётся из настроек`() {
        sample.commit(mapOf("a" to file("1")), message = "т\n\nCo-authored-by: n <n@x>\n")

        assertRefused(CloneRefusal.TooLarge(Limit.AUTHORS), source(settings.copy(maxAuthors = 1)))
    }

    @Test
    fun `коммит без строк автора и коммиттера не роняет разбор`() {
        sample.commitRaw("tree ${sample.tree(emptyList()).name}\nx")

        val step = source().steps().single()

        assertEquals(0L to emptyList<Person>(), step.time to step.authors)
    }

    @Test
    fun `порядок не зависит от дат коммитов`() {
        val first = sample.commit(mapOf("a" to file("1")), time = 3000)
        val second = sample.commit(mapOf("a" to file("1"), "b" to file("2")), first, time = 1000)
        sample.commit(mapOf("a" to file("1"), "b" to file("2"), "c" to file("3")), second, time = 2000)

        val steps = source().steps()

        assertEquals(listOf(3000L, 1000L, 2000L), steps.map { it.time })
        assertEquals(
            listOf("a", "b", "c"),
            steps.map { step ->
                step.changes
                    .filterIsInstance<Added>()
                    .single()
                    .path
            },
        )
    }

    @Test
    fun `consume вызывается для каждого коммита цепочки`() {
        val first = sample.commit(mapOf("a" to file("1")))
        val empty = sample.commit(mapOf("a" to file("1")), first)
        sample.commit(mapOf("a" to file("1"), "go.sum" to file("x")), empty)

        val source = source()

        assertEquals(3, source.length)
        assertEquals(listOf(listOf(Added("a", lines(1))), emptyList(), emptyList()), source.steps().map { it.changes })
    }

    @Test
    fun `строки`() {
        val long = "a\n".repeat(20)
        sample.commit(
            mapOf(
                "a" to file("a\nb"),
                "b" to file("a\n"),
                "c" to file(""),
                "d" to file("a\u0000b"),
                "e" to file(long),
                "f" to file("\u0000" + "a".repeat(20)),
                "g" to file("a".repeat(10)),
            ),
        )

        val step = source(settings.copy(maxCountedBytes = 10)).steps().single()

        assertEquals(
            listOf(
                Added("a", lines(2)),
                Added("b", lines(1)),
                Added("c", lines(0)),
                Added("d", Content.Binary),
                Added("e", Content.Uncounted),
                Added("f", Content.Binary),
                Added("g", lines(1)),
            ),
            step.changes,
        )
    }

    // Двадцать строк: правка одной оставляет сходство выше порога
    private fun body(name: String) = (1..20).joinToString("") { "$name строка $it\n" }

    @Test
    fun `переименования с прежним и новым содержимым`() {
        val first = sample.commit(mapOf("a" to file(body("a")), "old/b" to file(body("b"))))
        sample.commit(mapOf("c" to file(body("a") + "ещё\n"), "new/b" to file(body("b"))), first)

        assertEquals(
            listOf(Renamed("a", "c", lines(21)), Renamed("old/b", "new/b", null)),
            changes().last(),
        )
    }

    @Test
    fun `сверх порога сходства переезд с правкой это снос и постройка, без правки переименование`() {
        val first = sample.commit(mapOf("a" to file(body("a")), "old/b" to file(body("b"))))
        sample.commit(mapOf("c" to file(body("a") + "ещё\n"), "new/b" to file(body("b"))), first)

        assertEquals(
            listOf(Removed("a"), Added("c", lines(21)), Renamed("old/b", "new/b", null)),
            source(settings.copy(maxSimilarityBytes = 100))
                .steps()
                .last()
                .changes,
        )
    }

    @Test
    fun `перенос из исключённой папки и пустые файлы не переименования`() {
        val first = sample.commit(mapOf("vendor/a" to file("1"), "empty" to file("")))
        sample.commit(mapOf("src/a" to file("1"), "moved" to file("")), first)

        assertEquals(
            listOf(Removed("empty"), Added("moved", lines(0)), Added("src/a", lines(1))),
            changes().last(),
        )
    }

    @Test
    fun `шаг сверх предела переименований помечен`() {
        val first = sample.commit(mapOf("a" to file(body("a")), "b" to file(body("b"))))
        val second = sample.commit(mapOf("c" to file(body("a") + "1\n"), "d" to file(body("b") + "1\n")), first)
        sample.commit(mapOf("c" to file(body("a") + "1\n"), "e" to file(body("b") + "1\n")), second)

        val steps = source(settings.copy(renameLimit = 1)).steps()

        assertEquals(listOf(false, true, false), steps.map { it.renamesIncomplete })
    }

    @Test
    fun `срок, истёкший во время поиска переименований, это отказ`() {
        val first = sample.commit(mapOf("a" to file(body("a"))))
        sample.commit(mapOf("b" to file(body("a") + "1\n")), first)
        // Срок истекает только тогда, когда о нём спрашивает сам поиск из JGit
        val expiring =
            object : Clock() {
                override fun instant(): Instant {
                    val inSearch =
                        StackWalker.getInstance().walk { frames ->
                            frames.anyMatch { it.className.startsWith("org.eclipse.jgit.diff.") }
                        }
                    return if (inSearch) Instant.MAX else Instant.EPOCH
                }

                override fun getZone() = ZoneOffset.UTC

                override fun withZone(zone: ZoneId?) = this
            }

        assertRefused(CloneRefusal.Timeout, source(deadline = Instant.EPOCH.plusSeconds(1), clock = expiring))
    }

    @Test
    fun `смена только прав не изменение`() {
        val first = sample.commit(mapOf("run.sh" to file("1")))
        sample.commit(mapOf("run.sh" to sample.file("1", FileMode.EXECUTABLE_FILE)), first)

        assertEquals(listOf(listOf(Added("run.sh", lines(1))), emptyList()), changes())
    }

    @Test
    fun `симлинк и сабмодуль пропускаются`() {
        val link = sample.file("a", FileMode.SYMLINK)
        val module = SampleRepository.Entry(FileMode.GITLINK, ObjectId.fromString("1".repeat(40)))
        val first = sample.commit(mapOf("a" to file("1"), "b" to file("1"), "link" to link, "module" to module))
        sample.commit(mapOf("a" to link, "b" to module, "link" to file("2")), first)

        assertEquals(
            listOf(
                listOf(Added("a", lines(1)), Added("b", lines(1))),
                listOf(Removed("a"), Removed("b"), Added("link", lines(1))),
            ),
            changes(),
        )
    }

    @Test
    fun `изменение содержимого и удаление`() {
        val first = sample.commit(mapOf("a" to file("1"), "b" to file("1")))
        sample.commit(mapOf("a" to file("1\n2")), first)

        assertEquals(listOf(Modified("a", lines(2)), Removed("b")), changes().last())
    }

    @Test
    fun `исключённые пути не отдаются`() {
        val first =
            sample.commit(
                mapOf("vendor/in" to file("in"), "src/out" to file("out"), "src/app.min.js" to file("x")),
            )
        sample.commit(mapOf("src/in" to file("in"), "vendor/out" to file("out")), first)

        assertEquals(
            listOf(
                listOf(Added("src/out", lines(1))),
                listOf(Added("src/in", lines(1)), Removed("src/out")),
            ),
            changes(),
        )
    }

    @Test
    fun `имя не в UTF-8 и имя с переводом строки разбираются без исключения`() {
        val entry = file("1")
        val latin = byteArrayOf(0xE9.toByte())
        sample.commitTree(sample.tree(listOf("a\nb".encodeToByteArray() to entry, latin to entry)))

        assertEquals(listOf(Added("a\nb", lines(1)), Added("é", lines(1))), changes().single())
    }

    // Уровни из ссылок на одно поддерево: несколько объектов, а путей 10 в степени levels
    private fun bomb(
        leaf: ObjectId,
        levels: Int,
    ): ObjectId {
        var tree = leaf
        repeat(levels) {
            val folder = SampleRepository.Entry(FileMode.TREE, tree)
            tree = sample.tree(List(10) { "d$it".encodeToByteArray() to folder })
        }
        return tree
    }

    private fun leaf() = sample.tree(listOf("f".encodeToByteArray() to file("1")))

    @Test
    fun `шаг сверх предела записей отказывает, не собрав список`() {
        sample.commitTree(bomb(leaf(), 9))

        assertRefused(CloneRefusal.TooLarge(Limit.EVENTS), source(settings.copy(maxStepEntries = 10)))
    }

    @Test
    fun `дерево из одних папок тоже упирается в предел записей`() {
        sample.commitTree(bomb(sample.tree(emptyList()), 9))

        assertRefused(CloneRefusal.TooLarge(Limit.EVENTS), source(settings.copy(maxStepEntries = 10)))
    }

    @Test
    fun `в исключённую папку обход не заходит`() {
        val folder = SampleRepository.Entry(FileMode.TREE, bomb(leaf(), 9))
        sample.commitTree(sample.tree(listOf("vendor".encodeToByteArray() to folder)))

        val step = source(settings.copy(maxStepEntries = 1)).steps().single()

        assertEquals(emptyList<Any>(), step.changes)
    }

    @Test
    fun `истёкший срок обрывает обход деревьев`() {
        sample.commitTree(bomb(sample.tree(emptyList()), 9))
        // Каждое обращение к часам идёт за секунду: срок истекает уже внутри обхода
        val ticking =
            object : Clock() {
                private var now = Instant.EPOCH

                override fun instant(): Instant = now.also { now = now.plusSeconds(1) }

                override fun getZone() = ZoneOffset.UTC

                override fun withZone(zone: ZoneId?) = this
            }
        val unlimited = settings.copy(maxStepEntries = Int.MAX_VALUE)

        assertRefused(CloneRefusal.Timeout, source(unlimited, Instant.EPOCH.plusSeconds(100), ticking))
    }

    @Test
    fun `истёкший срок обрывает обход цепочки коммитов`() {
        sample.commit(mapOf("a" to file("1")))

        val refusal = assertThrows(HistoryRefused::class.java) { source(deadline = Instant.EPOCH).length }

        assertEquals(CloneRefusal.Timeout, refusal.reason)
    }

    @Test
    fun `имя длиннее предела отказывает`() {
        sample.commit(mapOf("a".repeat(101) to file("1")))

        assertRefused(CloneRefusal.TooLarge(Limit.PATH_LENGTH), source(settings.copy(maxPathLength = 100)))
    }

    @Test
    fun `путь папки длиннее предела отказывает до захода в неё`() {
        val empty = SampleRepository.Entry(FileMode.TREE, sample.tree(emptyList()))
        sample.commitTree(sample.tree(listOf("a".repeat(101).encodeToByteArray() to empty)))

        assertRefused(CloneRefusal.TooLarge(Limit.PATH_LENGTH), source(settings.copy(maxPathLength = 100)))
    }

    // Пять путей по 50 байт под одним длинным именем папки
    private fun longPaths(text: String) = List(5) { "d".repeat(48) + "/$it" to file(text) }.toMap()

    @Test
    fun `сумма путей шага сверх двух пределов отказывает`() {
        sample.commit(longPaths("1"))

        assertRefused(CloneRefusal.TooLarge(Limit.PATHS_LENGTH), source(settings.copy(maxPathBytes = 124)))
    }

    @Test
    fun `сумма путей считается по каждому шагу отдельно`() {
        val first = sample.commit(longPaths("1"))
        sample.commit(longPaths("2"), first)

        assertEquals(listOf(5, 5), source(settings.copy(maxPathBytes = 125)).steps().map { it.changes.size })
    }

    @Test
    fun `открытые деревья сверх предела отказывают`() {
        var tree = leaf()
        repeat(10) {
            tree = sample.tree(listOf("d".encodeToByteArray() to SampleRepository.Entry(FileMode.TREE, tree)))
        }
        sample.commitTree(tree)

        assertRefused(CloneRefusal.TooLarge(Limit.SIZE), source(settings.copy(maxTreeBytes = 100)))
    }

    @Test
    fun `пройденная папка в открытых деревьях не считается`() {
        // Корень около 280 байт и одна папка около 30: все десять сразу в предел не помещаются
        sample.commit(List(10) { "d$it/f" to file("1") }.toMap())

        assertEquals(
            10,
            source(settings.copy(maxTreeBytes = 350))
                .steps()
                .single()
                .changes.size,
        )
    }

    @Test
    fun `деревья обеих сторон шага считаются вместе`() {
        val first = sample.commit(mapOf("f".repeat(100) to file("1")))
        sample.commit(mapOf("f".repeat(100) to file("2")), first)

        val steps = mutableListOf<SourceStep>()
        val refusal =
            assertThrows(HistoryRefused::class.java) {
                source(settings.copy(maxTreeBytes = 200)).history(CountedPaths::isCounted) { steps.add(it) }
            }

        assertEquals(CloneRefusal.TooLarge(Limit.SIZE), refusal.reason)
        assertEquals(1, steps.size)
    }

    @Test
    fun `файл больше четырёх пределов не открывается`() {
        sample.commit(mapOf("a" to file("\u0000" + "a".repeat(40))))

        val step = source(settings.copy(maxCountedBytes = 10)).steps().single()

        assertEquals(listOf(Added("a", Content.Uncounted)), step.changes)
    }

    @Test
    fun `дата коммита после 2038 года не переполняется`() {
        sample.commit(mapOf("a" to file("1")), time = 4_000_000_000)

        assertEquals(4_000_000_000, source().steps().single().time)
    }

    @Test
    fun `нечитаемая дата коммита не роняет разбор`() {
        sample.commitDated(sample.tree(emptyList()), "99999999999999999 +0000")

        assertEquals(Long.MAX_VALUE, source().steps().single().time)
    }
}
