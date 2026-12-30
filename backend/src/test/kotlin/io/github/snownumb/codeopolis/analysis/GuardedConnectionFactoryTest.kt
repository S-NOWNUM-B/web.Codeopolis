package io.github.snownumb.codeopolis.analysis

import com.sun.net.httpserver.HttpServer
import io.github.snownumb.codeopolis.domain.CloneRefusal
import io.github.snownumb.codeopolis.domain.Limit
import io.github.snownumb.codeopolis.domain.Stage
import org.eclipse.jgit.api.Git
import org.eclipse.jgit.internal.JGitText
import org.eclipse.jgit.lib.ProgressMonitor
import org.eclipse.jgit.transport.HttpTransport
import org.eclipse.jgit.transport.Transport
import org.eclipse.jgit.transport.TransportHttp
import org.eclipse.jgit.transport.URIish
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertThrows
import org.junit.jupiter.api.Test
import java.net.InetSocketAddress
import java.net.URI
import java.time.Clock
import java.time.Duration
import java.time.Instant

class GuardedConnectionFactoryTest {
    private val clock = Clock.systemUTC()
    private val budget = CloneBudget(10, clock.instant().plusSeconds(60), clock)
    private val factory =
        GuardedConnectionFactory("https://github.com/a/b.git/", budget, HttpTransport.getConnectionFactory())

    private fun open(address: String) = factory.create(URI(address).toURL())

    @Test
    fun `пускает только к запрошенному репозиторию`() {
        open("https://github.com/a/b.git/info/refs?service=git-upload-pack")
        listOf(
            "https://evil.io/a/b.git/info/refs",
            "https://github.com/a/other.git/info/refs",
            "http://github.com/a/b.git/info/refs",
            "https://github.com/a/b.git/../c.git/info/refs",
            "https://github.com/a/b.git/%2e%2e/c.git/info/refs",
        ).forEach { assertThrows(ForbiddenAddressException::class.java, { open(it) }, it) }
    }

    @Test
    fun `обрывает скачивание сверх объёма`() {
        budget.spend(10)
        assertThrows(BudgetExceededException::class.java) { budget.spend(1) }
        assertEquals(CloneRefusal.TooLarge(Limit.SIZE), budget.exceeded)
    }

    @Test
    fun `обрывает скачивание после срока`() {
        val late = CloneBudget(10, clock.instant().minus(Duration.ofSeconds(1)), clock)
        assertThrows(BudgetExceededException::class.java) { late.spend(1) }
        assertEquals(CloneRefusal.Timeout, late.exceeded)
    }

    @Test
    fun `считает байты, прочитанные из соединения`() {
        val origin =
            server { exchange ->
                exchange.sendResponseHeaders(200, 11)
                exchange.responseBody.use { it.write(ByteArray(11)) }
            }
        try {
            val url = "http://127.0.0.1:${origin.address.port}/a/b.git/"
            val guard = GuardedConnectionFactory(url, budget, HttpTransport.getConnectionFactory())
            val stream = guard.create(URI("${url}info/refs").toURL()).inputStream
            assertThrows(BudgetExceededException::class.java) { stream.use { it.readAllBytes() } }
            assertEquals(CloneRefusal.TooLarge(Limit.SIZE), budget.exceeded)
        } finally {
            origin.stop(0)
        }
    }

    @Test
    fun `прерывает распаковку после срока`() {
        val late = CloneBudget(10, clock.instant().minus(Duration.ofSeconds(1)), clock)
        assertThrows(BudgetExceededException::class.java) { DeadlineMonitor(late).update(1) }
        assertThrows(BudgetExceededException::class.java) { DeadlineMonitor(late).beginTask("t", 1) }
    }

    @Test
    fun `не пускает http-адрес через другой транспорт`() {
        val transport = Transport.open(URIish("git://127.0.0.1/a/b.git"))
        transport.use {
            assertThrows(ForbiddenAddressException::class.java) {
                guarded("https://github.com/a/b.git", factory).configure(it)
            }
        }
    }

    @Test
    fun `имя с двумя точками внутри не считается выходом из папки`() {
        val dotted = GuardedConnectionFactory("https://github.com/a/b..c.git/", budget, HttpTransport.getConnectionFactory())
        dotted.create(URI("https://github.com/a/b..c.git/info/refs").toURL())
    }

    @Test
    fun `JGit не уходит по перенаправлению на чужой адрес`() {
        var strangerHits = 0
        val stranger =
            server { exchange ->
                strangerHits++
                exchange.sendResponseHeaders(404, -1)
            }
        val origin =
            server { exchange ->
                val target = "http://127.0.0.1:${stranger.address.port}${exchange.requestURI}"
                exchange.responseHeaders.add("Location", target)
                exchange.sendResponseHeaders(302, -1)
            }
        try {
            val url = "http://127.0.0.1:${origin.address.port}/a/b.git"
            val guard = GuardedConnectionFactory("$url/", budget, HttpTransport.getConnectionFactory())
            assertThrows(Exception::class.java) {
                Git
                    .lsRemoteRepository()
                    .setRemote(url)
                    .setTransportConfigCallback { (it as TransportHttp).setHttpConnectionFactory(guard) }
                    .call()
            }
            assertEquals(0, strangerHits)
        } finally {
            origin.stop(0)
            stranger.stop(0)
        }
    }

    private fun server(handler: com.sun.net.httpserver.HttpHandler) =
        HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0).apply {
            createContext("/", handler)
            start()
        }

    @Test
    fun `показывает числа только приёма объектов и распаковки дельт`() {
        val steps = mutableListOf<Triple<Stage, Int?, Int?>>()
        val budget = CloneBudget(1000, Instant.now().plusSeconds(60), Clock.systemUTC())
        val monitor = DeadlineMonitor(budget) { stage, done, total -> steps += Triple(stage, done, total) }

        monitor.beginTask("remote: Compressing objects", 10)
        monitor.update(1)
        monitor.endTask()
        monitor.beginTask(JGitText.get().receivingObjects, 10)
        monitor.update(3)
        monitor.endTask()
        monitor.beginTask(JGitText.get().resolvingDeltas, ProgressMonitor.UNKNOWN)
        monitor.update(2)

        assertEquals(
            listOf(
                Triple(Stage.DOWNLOADING, 0, 10),
                Triple(Stage.DOWNLOADING, 3, 10),
                Triple(Stage.RESOLVING, 0, null),
                Triple(Stage.RESOLVING, 2, null),
            ),
            steps,
        )
    }
}
