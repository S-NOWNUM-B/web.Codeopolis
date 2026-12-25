package io.github.snownumb.codeopolis.analysis

import com.sun.net.httpserver.HttpServer
import io.github.snownumb.codeopolis.domain.RepositoryLink
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertTimeoutPreemptively
import org.junit.jupiter.api.Test
import tools.jackson.databind.json.JsonMapper
import java.net.InetSocketAddress
import java.net.URI
import java.net.http.HttpClient
import java.time.Duration

class GitHubSizeProbeTest {
    private var status = 200
    private var body = """{"size": 2048}"""
    private var delay = Duration.ZERO
    private var pause = Duration.ZERO
    private var requested = ""

    private val server =
        HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0).apply {
            createContext("/") { exchange ->
                requested = exchange.requestURI.path
                Thread.sleep(delay)
                val bytes = body.toByteArray()
                if (status == 301) exchange.responseHeaders.add("Location", "/elsewhere")
                exchange.sendResponseHeaders(status, bytes.size.toLong())
                exchange.responseBody.use {
                    it.write(bytes, 0, 1)
                    it.flush()
                    Thread.sleep(pause)
                    it.write(bytes, 1, bytes.size - 1)
                }
            }
            start()
        }

    private val probe =
        GitHubSizeProbe(
            URI("http://127.0.0.1:${server.address.port}"),
            HttpClient.newBuilder().followRedirects(HttpClient.Redirect.NEVER).build(),
            JsonMapper.shared(),
        )

    private fun ask(timeout: Duration = Duration.ofSeconds(5)) = probe.sizeOf(RepositoryLink("a", "b"), timeout)

    @AfterEach
    fun stop() = server.stop(0)

    @Test
    fun `переводит размер из килобайт в байты`() {
        assertEquals(SizeAnswer.Known(2048 * 1024), ask())
        assertEquals("/repos/a/b", requested)
    }

    @Test
    fun `отсутствующий и переехавший репозиторий не найден`() {
        listOf(404, 301).forEach {
            status = it
            assertEquals(SizeAnswer.Missing, ask(), "$it")
        }
    }

    @Test
    fun `любой другой ответ оставляет размер неизвестным`() {
        listOf(403, 429, 500).forEach {
            status = it
            assertEquals(SizeAnswer.Unknown, ask(), "$it")
        }
        status = 200
        listOf("не json", "{}", """{"size": "много"}""").forEach {
            body = it
            assertEquals(SizeAnswer.Unknown, ask(), it)
        }
    }

    @Test
    fun `замерший после заголовков ответ не задерживает дольше тайм-аута`() {
        pause = Duration.ofSeconds(30)
        assertTimeoutPreemptively(Duration.ofSeconds(5)) {
            assertEquals(SizeAnswer.Unknown, ask(Duration.ofMillis(300)))
        }
    }

    @Test
    fun `медленный ответ не задерживает дольше тайм-аута`() {
        delay = Duration.ofSeconds(2)
        assertEquals(SizeAnswer.Unknown, ask(Duration.ofMillis(200)))
    }
}
