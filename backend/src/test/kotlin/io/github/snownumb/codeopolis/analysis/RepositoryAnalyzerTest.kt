package io.github.snownumb.codeopolis.analysis

import io.github.snownumb.codeopolis.domain.Building
import io.github.snownumb.codeopolis.domain.City
import io.github.snownumb.codeopolis.domain.CloneRefusal
import io.github.snownumb.codeopolis.domain.Event
import io.github.snownumb.codeopolis.domain.FileSource
import io.github.snownumb.codeopolis.domain.HistoryLimits
import io.github.snownumb.codeopolis.domain.HistoryRefused
import io.github.snownumb.codeopolis.domain.Limit
import io.github.snownumb.codeopolis.domain.PathAt
import io.github.snownumb.codeopolis.domain.SourceStep
import io.github.snownumb.codeopolis.domain.Step
import org.eclipse.jgit.errors.LargeObjectException
import org.eclipse.jgit.lib.FileMode
import org.eclipse.jgit.lib.ObjectId
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.extension.ExtendWith
import org.junit.jupiter.api.io.TempDir
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer
import org.springframework.boot.test.context.runner.ApplicationContextRunner
import org.springframework.boot.test.system.CapturedOutput
import org.springframework.boot.test.system.OutputCaptureExtension
import org.springframework.util.unit.DataSize
import java.io.IOException
import java.nio.file.Path
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.ZoneId
import java.time.ZoneOffset

@ExtendWith(OutputCaptureExtension::class)
class RepositoryAnalyzerTest {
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
    private val limits =
        HistoryLimits(
            maxEvents = 1000,
            maxPaths = 100,
            maxPathBytes = 100_000,
            maxPathLength = 1000,
            maxAuthors = 100,
            maxNameLength = 200,
        )

    // Часы двигает сам тест: так срок истекает в нужном месте ленты
    private class TestClock(
        var now: Instant = Instant.ofEpochSecond(1_000_000),
    ) : Clock() {
        override fun instant(): Instant = now

        override fun getZone() = ZoneOffset.UTC

        override fun withZone(zone: ZoneId?) = this
    }

    private val clock = TestClock()

    @BeforeEach
    fun create() {
        sample = SampleRepository(root)
    }

    @AfterEach
    fun close() = sample.close()

    private fun analyzer(sources: (Instant) -> FileSource = { GitFileSource(sample.repository, settings, it, clock) }) =
        RepositoryAnalyzer({ _, deadline -> sources(deadline) }, limits, Duration.ofMinutes(5), clock)

    private fun analyze(analyzer: RepositoryAnalyzer = analyzer()) = analyzer.analyze(sample.repository) { _, _ -> }

    private fun failing(failure: Throwable) =
        object : FileSource {
            override val length get() = 1

            override fun history(
                wanted: (String) -> Boolean,
                consume: (SourceStep) -> Unit,
            ) = throw failure
        }

    private fun refused(reason: CloneRefusal) = AnalysisOutcome.Refused(reason)

    private fun file(text: String) = sample.file(text)

    @Test
    fun `история с веткой, мержем и переносом собирается в город`() {
        val a = "a" to file("1\n")
        val b = file("1\n2\n3\n")
        val c = "c" to file("1\n2\n")
        val grown = "a" to file("1\n2\n")
        val first = sample.commit(mapOf(a, "src/b" to b), time = 100, name = "А", email = "a@x")
        val side = sample.commit(mapOf(a, "src/b" to b, c), first, time = 200, name = "Б", email = "b@x")
        val main = sample.commit(mapOf(grown, "src/b" to b), first, time = 150, name = "А", email = "a@x")
        val merge = sample.commit(mapOf(grown, "src/b" to b, c), main, side, time = 300, name = "М", email = "m@x")
        sample.commit(mapOf(grown, "lib/b" to b, c), merge, time = 400, name = "А", email = "a@x")
        val progress = mutableListOf<Pair<Int, Int>>()

        val outcome = analyzer().analyze(sample.repository) { done, total -> progress += done to total }

        assertEquals(
            AnalysisOutcome.Analyzed(
                City(
                    authors = listOf("А", "Б"),
                    steps =
                        listOf(
                            Step(100, listOf(0), false),
                            Step(150, listOf(0), false),
                            Step(300, listOf(1), false),
                            Step(400, listOf(0), false),
                        ),
                    buildings =
                        listOf(
                            Building(listOf(PathAt(0, "a")), listOf(Event(0, 1), Event(1, 2))),
                            Building(listOf(PathAt(0, "src/b"), PathAt(3, "lib/b")), listOf(Event(0, 3))),
                            Building(listOf(PathAt(2, "c")), listOf(Event(2, 2))),
                        ),
                ),
            ),
            outcome,
        )
        assertEquals(listOf(1 to 4, 2 to 4, 3 to 4, 4 to 4), progress)
    }

    @Test
    fun `срок, истёкший посреди ленты, это отказ`() {
        val first = sample.commit(mapOf("a" to file("1")))
        val second = sample.commit(mapOf("a" to file("2")), first)
        sample.commit(mapOf("a" to file("3")), second)
        val done = mutableListOf<Int>()

        val outcome =
            analyzer().analyze(sample.repository) { step, _ ->
                done += step
                clock.now = clock.now.plus(Duration.ofMinutes(5))
            }

        assertEquals(refused(CloneRefusal.Timeout), outcome)
        assertEquals(listOf(1), done)
    }

    @Test
    fun `отказ разбора сохраняет причину`() {
        sample.commit(mapOf("go.sum" to file("x")))

        assertEquals(refused(CloneRefusal.NoFiles), analyze())
        assertEquals(
            refused(CloneRefusal.TooLarge(Limit.PATHS)),
            analyze(analyzer { failing(HistoryRefused(CloneRefusal.TooLarge(Limit.PATHS))) }),
        )
    }

    @Test
    fun `нехватка памяти это слишком большой репозиторий`() {
        assertEquals(
            refused(CloneRefusal.TooLarge(Limit.SIZE)),
            analyze(analyzer { failing(OutOfMemoryError()) }),
        )
    }

    // Так JGit заворачивает нехватку памяти при разворачивании дельты
    @Test
    fun `объект, не поместившийся в память, это слишком большой репозиторий`() {
        assertEquals(
            refused(CloneRefusal.TooLarge(Limit.SIZE)),
            analyze(analyzer { failing(LargeObjectException.OutOfMemory(OutOfMemoryError())) }),
        )
    }

    @Test
    fun `отсутствующий объект это отказ без текста исключения`(output: CapturedOutput) {
        val missing = SampleRepository.Entry(FileMode.REGULAR_FILE, ObjectId.fromString("1".repeat(40)))
        sample.commitTree(sample.tree(listOf("a".encodeToByteArray() to missing)))

        assertEquals(refused(CloneRefusal.Unavailable), analyze())
        assertTrue("MissingObjectException" in output.all)
        assertFalse("1".repeat(40) in output.all)
    }

    @Test
    fun `любой сбой чтения не выносит текст исключения в лог`(output: CapturedOutput) {
        val secret = "/var/lib/codeopolis/clone-1"

        listOf(IOException(secret), IllegalStateException(secret)).forEach { failure ->
            assertEquals(refused(CloneRefusal.Unavailable), analyze(analyzer { failing(failure) }))
            assertTrue(failure.javaClass.name in output.all)
        }
        assertFalse(secret in output.all)
    }

    // Контекст целиком без MongoDB не поднять: настройки и бины разбора проверяются отдельно
    @Test
    fun `настройки из application yaml доходят до бинов`() {
        ApplicationContextRunner()
            .withInitializer(ConfigDataApplicationContextInitializer())
            .withUserConfiguration(AnalysisConfiguration::class.java)
            .run { context ->
                assertEquals(
                    HistoryLimits(1_000_000, 50_000, 8L * 1024 * 1024, 4096, 10_000, 200),
                    context.getBean(HistoryLimits::class.java),
                )
                assertEquals(
                    SourceSettings(
                        maxCountedBytes = 5L * 1024 * 1024,
                        renameLimit = 1000,
                        maxSimilarityBytes = 512 * 1024,
                        maxStepEntries = 100_000,
                        maxPathLength = 4096,
                        maxPathBytes = 8L * 1024 * 1024,
                        maxTreeBytes = 32L * 1024 * 1024,
                        maxAuthors = 10_000,
                    ),
                    context.getBean(SourceSettings::class.java),
                )
                assertEquals(Duration.ofMinutes(5), context.getBean(AnalysisProperties::class.java).timeout)
                assertEquals(DataSize.ofKilobytes(512), context.getBean(AnalysisProperties::class.java).maxSimilaritySize)
                context.getBean(RepositoryAnalyzer::class.java)
            }
    }
}
