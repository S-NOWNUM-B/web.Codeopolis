package io.github.snownumb.codeopolis.analysis

import io.github.snownumb.codeopolis.domain.City
import io.github.snownumb.codeopolis.domain.CityStamp
import io.github.snownumb.codeopolis.domain.CityStore
import io.github.snownumb.codeopolis.domain.CloneRefusal
import io.github.snownumb.codeopolis.domain.FailureReason
import io.github.snownumb.codeopolis.domain.JobState
import io.github.snownumb.codeopolis.domain.Limit
import io.github.snownumb.codeopolis.domain.RepositoryLink
import io.github.snownumb.codeopolis.domain.Stage
import io.github.snownumb.codeopolis.domain.StoredCity
import io.github.snownumb.codeopolis.domain.Submission
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.Dispatchers
import org.eclipse.jgit.api.Git
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertThrows
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.io.TempDir
import java.nio.file.Files
import java.nio.file.Path
import java.time.Duration
import java.time.Instant
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import kotlin.coroutines.CoroutineContext
import kotlin.io.path.exists

class AnalysisJobRunnerTest {
    @TempDir
    lateinit var root: Path

    private class FakeStore : CityStore {
        val cities = ConcurrentHashMap<String, StoredCity>()
        var refusal: CloneRefusal.TooLarge? = null

        fun put(
            name: String,
            sha: String = "sha",
        ) {
            cities["o/$name"] = StoredCity("o/$name", "main", sha, SAVED_AT, ByteArray(0))
        }

        override fun save(
            link: RepositoryLink,
            branch: String,
            headSha: String,
            city: City,
        ): CloneRefusal.TooLarge? {
            if (refusal == null) cities[key(link)] = StoredCity(key(link), branch, headSha, SAVED_AT, ByteArray(0))
            return refusal
        }

        override fun findCurrent(
            link: RepositoryLink,
            headSha: String,
        ) = findStamp(link)?.takeIf { it.headSha == headSha }

        override fun findReadable(link: RepositoryLink) = cities[key(link)]

        override fun findStamp(link: RepositoryLink) = cities[key(link)]?.let { CityStamp(it.headSha, it.analyzedAt) }

        override fun delete(link: RepositoryLink) {
            cities.remove(key(link))
        }

        private fun key(link: RepositoryLink) = "${link.owner}/${link.name}".lowercase()
    }

    private val store = FakeStore()
    private val clones = CopyOnWriteArrayList<Path>()
    private val heads = AtomicInteger()

    @Volatile
    private var tip = ""
    private var head: (RepositoryLink) -> HeadOutcome = { HeadOutcome.Found("main", "sha") }
    private var clone: (RepositoryLink, CloneProgress) -> CloneOutcome = { _, _ -> cloned() }
    private var analyze: (AnalysisProgress) -> AnalysisOutcome = { analyzed() }
    private var runner: AnalysisJobRunner? = null

    @AfterEach
    fun stop() {
        runner?.close()
    }

    private fun jobs(
        checking: Int = 6,
        analyzing: Int = 2,
        retention: Duration = Duration.ofMinutes(10),
        maxFinished: Int = 100,
        dispatcher: CoroutineDispatcher = Dispatchers.IO,
        perClient: Int = 1,
        checkingPerClient: Int = 3,
    ) = AnalysisJobRunner(
        JobSettings(checking, analyzing, retention, maxFinished, perClient, checkingPerClient),
        {
            heads.incrementAndGet()
            head(it)
        },
        { link, progress -> clone(link, progress) },
        { _, progress -> analyze(progress) },
        store,
        dispatcher,
    ).also { runner = it }

    private fun cloned(): CloneOutcome.Cloned {
        val directory = Files.createTempDirectory(root, "clone-")
        clones.add(directory)
        SampleRepository(directory).use { tip = it.commit(emptyMap()).name }
        return CloneOutcome.Cloned(Git.open(directory.toFile()), directory)
    }

    private fun analyzed() = AnalysisOutcome.Analyzed(City(emptyList(), emptyList(), emptyList()))

    private fun AnalysisJobRunner.start(
        name: String,
        client: String = CLIENT,
    ) = submit("https://github.com/o/$name", client)

    private fun AnalysisJobRunner.outcome(name: String) = find("o", name)!!.await(Duration.ofSeconds(5)) { it is JobState.Finished }

    private fun AnalysisJobRunner.run(
        name: String,
        client: String = CLIENT,
    ): JobState {
        assertEquals(Submission.Accepted("o", name), start(name, client))
        return outcome(name)
    }

    private fun failed(
        reason: FailureReason,
        limit: Limit? = null,
    ) = JobState.Failed(reason, limit)

    // Держит задание внутри шага, пока тест не отпустит
    private class Gate {
        private val entered = CountDownLatch(1)
        private val release = CountDownLatch(1)

        fun pass() {
            entered.countDown()
            release.await(5, TimeUnit.SECONDS)
        }

        fun awaitEntered() = assertTrue(entered.await(5, TimeUnit.SECONDS), "задание не дошло до шага")

        fun open() = release.countDown()
    }

    @Test
    fun `отклоняет чужую ссылку без задания`() {
        assertEquals(Submission.InvalidLink, jobs().submit("https://gitlab.com/o/a", CLIENT))
        assertEquals(0, heads.get())
    }

    @Test
    fun `присоединяет к идущему заданию без второго места сверки`() {
        val gate = Gate()
        head = {
            gate.pass()
            HeadOutcome.Refused(CloneRefusal.Unavailable)
        }
        val jobs = jobs(checking = 1)
        jobs.start("a")
        gate.awaitEntered()

        assertEquals(Submission.Accepted("O", "A"), jobs.submit("https://github.com/O/A.git", CLIENT))
        assertEquals(Submission.Busy, jobs.start("b"))
        assertNull(jobs.find("o", "b"))

        gate.open()
        jobs.outcome("a")
        assertEquals(1, heads.get())
        assertEquals(Submission.Accepted("o", "b"), jobs.start("b"))
    }

    @Test
    fun `заменяет завершённое задание новым`() {
        val jobs = jobs()
        jobs.run("a")
        jobs.run("a")

        assertEquals(2, heads.get())
    }

    @Test
    fun `разбирает, записывает город и удаляет клон`() {
        val gates = List(3) { Gate() }
        head = {
            gates[0].pass()
            HeadOutcome.Found("main", "sha")
        }
        clone = { _, progress ->
            progress.step(Stage.RESOLVING, 3, 7)
            gates[1].pass()
            cloned()
        }
        analyze = { progress ->
            progress.step(2, 5)
            gates[2].pass()
            analyzed()
        }
        val jobs = jobs()
        jobs.start("a")
        val view = jobs.find("o", "a")!!
        val seen = mutableListOf<JobState>()

        gates.forEach { gate ->
            gate.awaitEntered()
            seen += view.await(Duration.ofSeconds(1)) { true }
            gate.open()
        }

        assertEquals(JobState.Done(SAVED_AT, stale = false), jobs.outcome("a"))
        assertEquals(
            listOf(
                JobState.Progress(Stage.CHECKING),
                JobState.Progress(Stage.RESOLVING, 3, 7),
                JobState.Progress(Stage.ANALYZING, 2, 5),
            ),
            seen,
        )
        // Голова и ветка берутся из клона, а не из сверки: между ними мог пройти push
        assertEquals("trunk", store.cities.getValue("o/a").branch)
        assertEquals(tip, store.cities.getValue("o/a").headSha)
        assertFalse(clones.single().exists(), "клон не удалён")
    }

    @Test
    fun `открывает сохранённый город при занятых местах разбора`() {
        val gate = Gate()
        clone = { _, _ ->
            gate.pass()
            CloneOutcome.Refused(CloneRefusal.NotFound)
        }
        store.put("cached")
        val jobs = jobs(analyzing = 1)
        jobs.start("a")
        gate.awaitEntered()

        assertEquals(JobState.Done(SAVED_AT, stale = false), jobs.run("cached"))
        assertEquals(failed(FailureReason.BUSY), jobs.run("b"))

        gate.open()
        jobs.outcome("a")
        assertEquals(failed(FailureReason.NOT_FOUND), jobs.run("b"))
    }

    @Test
    fun `не даёт одному клиенту занять второе место разбора`() {
        val gate = Gate()
        clone = { link, _ ->
            if (link.name == "a") gate.pass()
            CloneOutcome.Refused(CloneRefusal.NotFound)
        }
        val jobs = jobs(analyzing = 3)
        jobs.start("a")
        gate.awaitEntered()

        assertEquals(failed(FailureReason.BUSY), jobs.run("b"))
        assertEquals(failed(FailureReason.NOT_FOUND), jobs.run("c", OTHER))

        gate.open()
        jobs.outcome("a")
        assertEquals(failed(FailureReason.NOT_FOUND), jobs.run("b"))
    }

    @Test
    fun `не считает клиенту кэш и присоединение к чужому разбору`() {
        val own = Gate()
        val foreign = Gate()
        clone = { link, _ ->
            (if (link.name == "own") own else foreign).pass()
            CloneOutcome.Refused(CloneRefusal.NotFound)
        }
        store.put("cached")
        val jobs = jobs(analyzing = 3)
        jobs.start("foreign", OTHER)
        foreign.awaitEntered()

        // Присоединение не занимает место клиента, поэтому свой разбор после него идёт
        assertEquals(Submission.Accepted("o", "foreign"), jobs.start("foreign"))
        jobs.start("own")
        own.awaitEntered()
        assertEquals(JobState.Done(SAVED_AT, stale = false), jobs.run("cached"))
        assertEquals(Submission.Accepted("o", "foreign"), jobs.start("foreign"))

        own.open()
        foreign.open()
        jobs.outcome("own")
        jobs.outcome("foreign")
    }

    @Test
    fun `не держит место клиента после отказа из-за занятых мест разбора`() {
        val gate = Gate()
        clone = { link, _ ->
            if (link.name == "a") gate.pass()
            CloneOutcome.Refused(CloneRefusal.NotFound)
        }
        val jobs = jobs(analyzing = 1)
        jobs.start("a")
        gate.awaitEntered()
        assertEquals(failed(FailureReason.BUSY), jobs.run("b", OTHER))

        gate.open()
        jobs.outcome("a")
        assertEquals(failed(FailureReason.NOT_FOUND), jobs.run("b", OTHER))
    }

    @Test
    fun `не отказывает присоединившемуся из-за разбора создателя задания`() {
        val own = Gate()
        val check = Gate()
        head = {
            if (it.name == "shared") check.pass()
            HeadOutcome.Found("main", "sha")
        }
        clone = { link, _ ->
            if (link.name == "own") own.pass()
            CloneOutcome.Refused(CloneRefusal.NotFound)
        }
        val jobs = jobs(analyzing = 3)
        jobs.start("own")
        own.awaitEntered()
        jobs.start("shared")
        check.awaitEntered()
        assertEquals(Submission.Accepted("o", "shared"), jobs.start("shared", OTHER))

        check.open()

        assertEquals(failed(FailureReason.NOT_FOUND), jobs.outcome("shared"))
        own.open()
        jobs.outcome("own")
    }

    @Test
    fun `не даёт одному клиенту занять все места сверки`() {
        val gate = Gate()
        head = {
            gate.pass()
            HeadOutcome.Refused(CloneRefusal.NotFound)
        }
        val jobs = jobs(checkingPerClient = 2)
        jobs.start("a")
        jobs.start("b")

        assertEquals(Submission.Busy, jobs.start("c"))
        assertNull(jobs.find("o", "c"))
        assertEquals(Submission.Accepted("o", "d"), jobs.start("d", OTHER))

        gate.open()
        listOf("a", "b", "d").forEach { jobs.outcome(it) }
        assertEquals(Submission.Accepted("o", "c"), jobs.start("c"))
        jobs.outcome("c")
    }

    @Test
    fun `освобождает место сверки до клона и разбора`() {
        val gate = Gate()
        clone = { _, _ ->
            gate.pass()
            CloneOutcome.Refused(CloneRefusal.NotFound)
        }
        store.put("cached")
        val jobs = jobs(checking = 1)
        jobs.start("a")
        gate.awaitEntered()

        assertEquals(JobState.Done(SAVED_AT, stale = false), jobs.run("cached"))

        gate.open()
        jobs.outcome("a")
    }

    @Test
    fun `не теряет место сверки и ключ, когда задание не удалось запустить`() {
        var broken = true
        val failing =
            object : CoroutineDispatcher() {
                override fun dispatch(
                    context: CoroutineContext,
                    block: Runnable,
                ) {
                    if (broken) throw OutOfMemoryError("нет потоков")
                    Dispatchers.IO.dispatch(context, block)
                }
            }
        val jobs = jobs(checking = 1, dispatcher = failing)

        assertThrows(Throwable::class.java) { jobs.start("a") }
        assertEquals(failed(FailureReason.INTERNAL), jobs.outcome("a"))

        broken = false
        assertEquals(JobState.Done(SAVED_AT, stale = false), jobs.run("a"))
    }

    @Test
    fun `освобождает оба места после любого падения`() {
        val jobs = jobs(checking = 1, analyzing = 1)
        listOf(
            IllegalStateException("диск") to failed(FailureReason.INTERNAL),
            OutOfMemoryError("куча") to failed(FailureReason.TOO_LARGE, Limit.SIZE),
            AssertionError("ошибка") to failed(FailureReason.INTERNAL),
        ).forEachIndexed { index, (failure, expected) ->
            analyze = { throw failure }
            assertEquals(expected, jobs.run("analyze$index"))
            analyze = { analyzed() }
            head = { throw failure }
            assertEquals(expected, jobs.run("head$index"))
            head = { HeadOutcome.Found("main", "sha") }
        }
        assertEquals(JobState.Done(SAVED_AT, stale = false), jobs.run("after"))
        assertTrue(clones.none { it.exists() }, "клон остался после падения")
    }

    @Test
    fun `отдаёт сохранённую копию, когда GitHub не отвечает`() {
        val jobs = jobs()
        listOf(CloneRefusal.Unavailable, CloneRefusal.Timeout).forEachIndexed { index, reason ->
            head = { HeadOutcome.Refused(reason) }
            store.put("cached$index", "old")

            assertEquals(JobState.Done(SAVED_AT, stale = true), jobs.run("cached$index"))
        }
        head = { HeadOutcome.Refused(CloneRefusal.Unavailable) }
        assertEquals(failed(FailureReason.UNAVAILABLE), jobs.run("new"))
        head = { HeadOutcome.Refused(CloneRefusal.Timeout) }
        assertEquals(failed(FailureReason.TIMEOUT), jobs.run("other"))
    }

    @Test
    fun `стирает сохранённый город только у пропавшего репозитория`() {
        val jobs = jobs()
        store.put("a")
        listOf(
            CloneRefusal.NotFound to failed(FailureReason.NOT_FOUND),
            CloneRefusal.Empty to failed(FailureReason.EMPTY),
            CloneRefusal.TooLarge(Limit.SIZE) to failed(FailureReason.TOO_LARGE, Limit.SIZE),
        ).forEach { (reason, expected) ->
            head = { HeadOutcome.Refused(reason) }
            assertEquals(expected, jobs.run("a"))
            assertTrue(store.cities.containsKey("o/a"), "город стёрт по отказу $reason")
        }

        head = { HeadOutcome.Refused(CloneRefusal.NotFound, gone = true) }

        assertEquals(failed(FailureReason.NOT_FOUND), jobs.run("a"))
        assertFalse(store.cities.containsKey("o/a"))
    }

    @Test
    fun `отказ клона, разбора и записи становится итогом и не трогает прежний город`() {
        val jobs = jobs()
        store.put("a", "old")

        clone = { _, _ -> CloneOutcome.Refused(CloneRefusal.NotFound) }
        assertEquals(failed(FailureReason.NOT_FOUND), jobs.run("a"))
        clone = { _, _ -> cloned() }
        analyze = { AnalysisOutcome.Refused(CloneRefusal.NoFiles) }
        assertEquals(failed(FailureReason.NO_FILES), jobs.run("a"))
        analyze = { analyzed() }
        store.refusal = CloneRefusal.TooLarge(Limit.CITY_SIZE)
        assertEquals(failed(FailureReason.TOO_LARGE, Limit.CITY_SIZE), jobs.run("a"))

        assertEquals("old", store.cities.getValue("o/a").headSha)
        assertTrue(clones.none { it.exists() }, "клон остался после отказа")
    }

    @Test
    fun `убирает завершённое задание по истечении срока`() {
        val jobs = jobs(retention = Duration.ofMillis(100))
        jobs.run("a")

        awaitGone(jobs, "a")
    }

    @Test
    fun `таймер прежнего задания не убирает новое`() {
        val jobs = jobs(retention = Duration.ofMillis(300))
        jobs.run("a")
        val gate = Gate()
        head = {
            gate.pass()
            HeadOutcome.Found("main", "sha")
        }
        jobs.start("a")
        gate.awaitEntered()

        Thread.sleep(600)

        assertEquals(JobState.Progress(Stage.CHECKING), jobs.find("o", "a")!!.await(Duration.ZERO) { true })
        gate.open()
        // Задание должно закончить с временной папкой до её удаления
        jobs.outcome("a")
    }

    @Test
    fun `держит не больше заданного числа завершённых`() {
        val jobs = jobs(maxFinished = 2)
        listOf("a", "b", "c").forEach { jobs.run(it) }

        awaitGone(jobs, "a")
        assertTrue(jobs.find("o", "b") != null && jobs.find("o", "c") != null)
    }

    private fun awaitGone(
        jobs: AnalysisJobRunner,
        name: String,
    ) {
        val deadline = Instant.now().plusSeconds(5)
        while (jobs.find("o", name) != null) {
            assertTrue(Instant.now().isBefore(deadline), "задание $name осталось в памяти")
            Thread.sleep(10)
        }
    }

    private companion object {
        const val CLIENT = "192.0.2.1"
        const val OTHER = "192.0.2.2"

        val SAVED_AT: Instant = Instant.parse("2026-12-30T10:00:00Z")
    }
}
