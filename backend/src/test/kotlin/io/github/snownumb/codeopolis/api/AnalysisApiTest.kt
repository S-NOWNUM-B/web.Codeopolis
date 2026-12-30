package io.github.snownumb.codeopolis.api

import io.github.snownumb.codeopolis.TestcontainersConfiguration
import io.github.snownumb.codeopolis.domain.AnalysisJobs
import io.github.snownumb.codeopolis.domain.City
import io.github.snownumb.codeopolis.domain.CityStamp
import io.github.snownumb.codeopolis.domain.CityStore
import io.github.snownumb.codeopolis.domain.CloneRefusal
import io.github.snownumb.codeopolis.domain.FailureReason
import io.github.snownumb.codeopolis.domain.JobState
import io.github.snownumb.codeopolis.domain.JobView
import io.github.snownumb.codeopolis.domain.Limit
import io.github.snownumb.codeopolis.domain.RepositoryLink
import io.github.snownumb.codeopolis.domain.Stage
import io.github.snownumb.codeopolis.domain.StoredCity
import io.github.snownumb.codeopolis.domain.Submission
import org.junit.jupiter.api.Assertions.assertArrayEquals
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.extension.ExtendWith
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.context.TestConfiguration
import org.springframework.boot.test.system.CapturedOutput
import org.springframework.boot.test.system.OutputCaptureExtension
import org.springframework.boot.test.web.server.LocalServerPort
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Import
import org.springframework.context.annotation.Primary
import java.io.BufferedReader
import java.net.Socket
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.time.Duration
import java.time.Instant
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

@SpringBootTest(
    webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = [
        "codeopolis.jobs.stream.subscribers=2",
        "codeopolis.jobs.stream.interval=1s",
        "codeopolis.jobs.stream.heartbeat=100ms",
        "codeopolis.cities.sending=2",
    ],
)
@Import(TestcontainersConfiguration::class, AnalysisApiTest.Fakes::class)
@ExtendWith(OutputCaptureExtension::class)
class AnalysisApiTest(
    @param:Autowired private val jobs: FakeJobs,
    @param:Autowired private val store: FakeStore,
) {
    class FakeJob : JobView {
        @Volatile
        var state: JobState = JobState.Progress(Stage.CHECKING)

        override fun await(
            timeout: Duration,
            condition: (JobState) -> Boolean,
        ): JobState {
            val deadline = System.nanoTime() + timeout.toNanos()
            while (!condition(state) && System.nanoTime() < deadline) Thread.sleep(5)
            return state
        }
    }

    class FakeJobs : AnalysisJobs {
        val jobs = ConcurrentHashMap<String, FakeJob>()

        @Volatile
        var client: String? = null

        override fun submit(
            link: String,
            client: String,
        ): Submission {
            this.client = client
            return when (link) {
                "invalid" -> Submission.InvalidLink
                "busy" -> Submission.Busy
                else -> Submission.Accepted("Owner", "Repo")
            }
        }

        override fun find(
            owner: String,
            name: String,
        ): JobView? = jobs["$owner/$name"]

        fun add(name: String) = FakeJob().also { jobs["o/$name"] = it }
    }

    class FakeStore : CityStore {
        var city: StoredCity? = null
        var asked: RepositoryLink? = null
        val reads = AtomicInteger()

        @Volatile
        var hold: CountDownLatch? = null

        override fun save(
            link: RepositoryLink,
            branch: String,
            headSha: String,
            city: City,
        ): CloneRefusal.TooLarge? = null

        override fun findCurrent(
            link: RepositoryLink,
            headSha: String,
        ): CityStamp? = null

        override fun findStamp(link: RepositoryLink) = city?.let { CityStamp(it.headSha, it.analyzedAt) }.also { asked = link }

        override fun findReadable(link: RepositoryLink): StoredCity? {
            asked = link
            reads.incrementAndGet()
            hold?.await(5, TimeUnit.SECONDS)
            return city
        }

        override fun delete(link: RepositoryLink) = Unit
    }

    @TestConfiguration(proxyBeanMethods = false)
    class Fakes {
        @Bean
        @Primary
        fun fakeJobs() = FakeJobs()

        @Bean
        @Primary
        fun fakeStore() = FakeStore()
    }

    @LocalServerPort
    private var port = 0

    private val client = HttpClient.newHttpClient()

    private fun uri(path: String) = URI("http://127.0.0.1:$port$path")

    private fun post(
        body: String,
        type: String = "application/json",
    ) = client.send(
        HttpRequest
            .newBuilder(uri("/api/analyses"))
            .header("Content-Type", type)
            .POST(HttpRequest.BodyPublishers.ofString(body))
            .build(),
        HttpResponse.BodyHandlers.ofString(),
    )

    private fun events(name: String): HttpResponse<java.io.InputStream> =
        client.send(
            HttpRequest
                .newBuilder(uri("/api/analyses/o/$name/events"))
                .timeout(Duration.ofSeconds(10))
                .build(),
            HttpResponse.BodyHandlers.ofInputStream(),
        )

    // По формату SSE один пробел после двоеточия к значению не относится
    private fun plain(text: String) = text.replace(Regex("(?m)^(event|data): "), "$1:")

    // Строки одного события до пустой строки; комментарии отдаются отдельными событиями
    private fun BufferedReader.event(): String =
        plain(
            generateSequence { readLine() }
                .takeWhile { it.isNotEmpty() }
                .joinToString("\n"),
        )

    private fun BufferedReader.message(): String = generateSequence { event() }.first { !it.startsWith(":") }

    @Test
    fun `принимает ссылку и отвечает владельцем и именем`() {
        val response = post("""{"url": "https://github.com/Owner/Repo"}""")

        assertEquals(202, response.statusCode())
        assertEquals("""{"owner":"Owner","name":"Repo"}""", response.body())
    }

    @Test
    fun `отвечает на плохую ссылку и занятые места problem json с причиной`() {
        listOf(Triple("invalid", 400, "INVALID_LINK"), Triple("busy", 429, "BUSY")).forEach { (link, status, reason) ->
            val response = post("""{"url": "$link"}""")

            assertEquals(status, response.statusCode())
            assertEquals("application/problem+json", response.headers().firstValue("Content-Type").get())
            assertTrue("\"reason\":\"$reason\"" in response.body(), response.body())
        }
    }

    @Test
    fun `принимает только json со ссылкой`() {
        assertEquals(415, post("""{"url": "x"}""", "text/plain").statusCode())
        assertEquals(400, post("{}").statusCode())
    }

    @Test
    fun `берёт адрес клиента у прокси и не верит дописанному клиентом`() {
        val clientFor = { forwarded: String? ->
            val request =
                HttpRequest
                    .newBuilder(uri("/api/analyses"))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString("""{"url": "x"}"""))
            forwarded?.let { request.header("X-Forwarded-For", it) }
            client.send(request.build(), HttpResponse.BodyHandlers.discarding())
            jobs.client
        }

        assertEquals("127.0.0.1", clientFor(null))
        assertEquals("203.0.113.5", clientFor("203.0.113.5"))
        // Левее настоящего адреса клиент может дописать что угодно
        assertEquals("203.0.113.5", clientFor("198.51.100.1, 203.0.113.5"))
    }

    @Test
    fun `на несуществующее задание отвечает потоком с JOB_GONE`() {
        val response = events("gone")

        assertEquals(200, response.statusCode())
        assertTrue(
            response
                .headers()
                .firstValue("Content-Type")
                .get()
                .startsWith("text/event-stream"),
        )
        assertEquals("event:failed\ndata:{\"reason\":\"JOB_GONE\"}\n\n", plain(response.body().reader().readText()))
    }

    @Test
    fun `первым отдаёт последнее состояние, затем итог, и закрывает поток`() {
        val job = jobs.add("flow")
        job.state = JobState.Progress(Stage.ANALYZING, 2, 5)
        events("flow").body().bufferedReader().use { stream ->
            assertEquals("event:progress\ndata:{\"stage\":\"ANALYZING\",\"done\":2,\"total\":5}", stream.message())

            job.state = JobState.Done(Instant.parse("2026-12-30T10:00:00Z"), stale = false)

            assertEquals("event:done\ndata:{\"analyzedAt\":\"2026-12-30T10:00:00Z\",\"stale\":false}", stream.message())
            assertEquals("", stream.readText())
        }
    }

    @Test
    fun `называет предел только у слишком большого`() {
        val job = jobs.add("big")
        job.state = JobState.Failed(FailureReason.TOO_LARGE, Limit.EVENTS)

        val body = plain(events("big").body().reader().readText())

        assertEquals("event:failed\ndata:{\"reason\":\"TOO_LARGE\",\"limit\":\"EVENTS\"}\n\n", body)
    }

    @Test
    fun `прореживает прогресс, но не задерживает итог`() {
        val job = jobs.add("fast")
        events("fast").body().bufferedReader().use { stream ->
            stream.message()
            val started = System.nanoTime()
            repeat(50) {
                job.state = JobState.Progress(Stage.ANALYZING, it, 50)
                Thread.sleep(10)
            }
            job.state = JobState.Failed(FailureReason.INTERNAL)
            val rest = generateSequence { stream.message().ifEmpty { null } }.toList()
            val elapsed = Duration.ofNanos(System.nanoTime() - started)

            assertEquals("event:failed\ndata:{\"reason\":\"INTERNAL\"}", rest.last())
            assertTrue(rest.size <= elapsed.toMillis() / 1000 + 2, "слишком часто: ${rest.size} за $elapsed")
        }
    }

    @Test
    fun `отдаёт итог, не дожидаясь конца паузы прореживания`() {
        val job = jobs.add("prompt")
        events("prompt").body().bufferedReader().use { stream ->
            // После первого события подписчик уже стоит в паузе
            stream.message()
            Thread.sleep(100)
            val started = System.nanoTime()
            job.state = JobState.Failed(FailureReason.INTERNAL)

            assertEquals("event:failed\ndata:{\"reason\":\"INTERNAL\"}", stream.message())
            val elapsed = Duration.ofNanos(System.nanoTime() - started)
            assertTrue(elapsed < Duration.ofMillis(500), "итог задержан на $elapsed")
        }
    }

    @Test
    fun `на HEAD не занимает место подписчика`() {
        val job = jobs.add("head")
        repeat(3) {
            val request =
                HttpRequest
                    .newBuilder(uri("/api/analyses/o/head/events"))
                    .method("HEAD", HttpRequest.BodyPublishers.noBody())
                    .timeout(Duration.ofSeconds(10))
                    .build()

            assertEquals(200, client.send(request, HttpResponse.BodyHandlers.discarding()).statusCode())
        }

        events("head").body().bufferedReader().use { stream ->
            assertTrue("progress" in stream.message())
            job.state = JobState.Failed(FailureReason.INTERNAL)
            stream.readText()
        }
    }

    @Test
    fun `шлёт комментарий, пока состояние не меняется`() {
        val job = jobs.add("quiet")
        events("quiet").body().bufferedReader().use { stream ->
            stream.message()

            assertTrue(stream.event().startsWith(":"))

            job.state = JobState.Failed(FailureReason.INTERNAL)
        }
    }

    @Test
    fun `отказывает подписчику сверх числа мест, а задание идёт дальше`() {
        val job = jobs.add("crowd")
        val first = events("crowd").body().bufferedReader()
        val second = events("crowd").body().bufferedReader()
        first.message()
        second.message()

        assertEquals("event:failed\ndata:{\"reason\":\"BUSY\"}\n\n", plain(events("crowd").body().reader().readText()))

        job.state = JobState.Failed(FailureReason.INTERNAL)
        listOf(first, second).forEach { it.use { stream -> assertTrue("INTERNAL" in stream.message()) } }
        // Места вернулись
        awaitFreePlaces()
    }

    private fun awaitFreePlaces() {
        val probe = jobs.add("probe")
        val deadline = Instant.now().plusSeconds(5)
        while (true) {
            val streams = List(2) { events("probe").body().bufferedReader() }
            val accepted = streams.count { "progress" in it.message() }
            probe.state = JobState.Failed(FailureReason.INTERNAL)
            streams.forEach { it.use { stream -> stream.readText() } }
            probe.state = JobState.Progress(Stage.CHECKING)
            if (accepted == 2) return
            assertTrue(Instant.now().isBefore(deadline), "места подписчиков не освободились")
            Thread.sleep(50)
        }
    }

    @Test
    fun `отключившийся клиент освобождает место и не пишет ошибку в лог`(output: CapturedOutput) {
        val job = jobs.add("left")
        repeat(2) {
            Socket("127.0.0.1", port).use { socket ->
                // Сброс вместо вежливого закрытия: так обрывается соединение у закрытой вкладки за прокси
                socket.setSoLinger(true, 0)
                socket.getOutputStream().write("GET /api/analyses/o/left/events HTTP/1.1\r\nHost: x\r\n\r\n".toByteArray())
                val reader = socket.getInputStream().bufferedReader()
                generateSequence { reader.readLine() }.first { it.startsWith("data:") }
            }
        }
        repeat(20) {
            job.state = JobState.Progress(Stage.ANALYZING, it, 20)
            Thread.sleep(50)
        }

        awaitFreePlaces()
        // Диспетчеризация ошибки контейнером идёт после отправки
        Thread.sleep(500)

        assertFalse(" ERROR " in output.all, output.all)
        assertFalse(" WARN " in output.all, output.all)
        // Непойманное в потоке отправки печатается мимо логгера
        assertFalse("Exception" in output.all, output.all)
    }

    private fun city(headers: Map<String, String> = emptyMap()): HttpResponse<ByteArray> {
        val request = HttpRequest.newBuilder(uri("/api/cities/Owner/Repo"))
        headers.forEach { (name, value) -> request.header(name, value) }
        return client.send(request.build(), HttpResponse.BodyHandlers.ofByteArray())
    }

    @Test
    fun `отдаёт сохранённый город сжатыми байтами с заголовками`() {
        val payload = byteArrayOf(31, -117, 8, 0, 1, 2, 3)
        store.city = StoredCity("Owner/Repo", "ветка/а б", "abc", Instant.parse("2026-12-30T10:00:00Z"), payload)

        val response = city()

        assertEquals(200, response.statusCode())
        assertArrayEquals(payload, response.body())
        val header = { name: String -> response.headers().firstValue(name).orElse(null) }
        assertEquals("gzip", header("Content-Encoding"))
        assertEquals("application/json", header("Content-Type"))
        assertEquals("Owner%2FRepo", header("X-City-Name"))
        assertEquals("%D0%B2%D0%B5%D1%82%D0%BA%D0%B0%2F%D0%B0%20%D0%B1", header("X-City-Branch"))
        assertEquals("abc", header("X-City-Head"))
        assertEquals("2026-12-30T10:00:00Z", header("X-City-Analyzed-At"))
        assertEquals("no-cache", header("Cache-Control"))
        assertEquals(RepositoryLink("Owner", "Repo"), store.asked)

        store.reads.set(0)
        val again = city(mapOf("If-None-Match" to header("ETag")))

        assertEquals(304, again.statusCode())
        assertEquals(header("ETag"), again.headers().firstValue("ETag").orElse(null))
        assertEquals("no-cache", again.headers().firstValue("Cache-Control").orElse(null))
        assertEquals(0, store.reads.get(), "ради 304 город прочитан целиком")
    }

    @Test
    fun `читает и отдаёт не больше заданного числа городов разом`() {
        store.city = StoredCity("Owner/Repo", "main", "abc", Instant.parse("2026-12-30T10:00:00Z"), ByteArray(3))
        store.reads.set(0)
        val release = CountDownLatch(1)
        store.hold = release
        try {
            val request = HttpRequest.newBuilder(uri("/api/cities/Owner/Repo")).build()
            val responses = List(3) { client.sendAsync(request, HttpResponse.BodyHandlers.ofByteArray()) }
            Thread.sleep(500)

            assertEquals(2, store.reads.get())

            release.countDown()
            responses.forEach { assertEquals(200, it.get(5, TimeUnit.SECONDS).statusCode()) }
        } finally {
            release.countDown()
            store.hold = null
        }
    }

    @Test
    fun `отвечает не найден, когда города нет`() {
        store.city = null

        val response = city()

        assertEquals(404, response.statusCode())
        assertEquals("application/problem+json", response.headers().firstValue("Content-Type").get())
        assertTrue("\"reason\":\"NOT_FOUND\"" in String(response.body()))
    }
}
