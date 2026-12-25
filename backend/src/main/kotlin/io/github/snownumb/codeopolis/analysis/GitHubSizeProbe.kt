package io.github.snownumb.codeopolis.analysis

import io.github.snownumb.codeopolis.domain.RepositoryLink
import tools.jackson.core.JacksonException
import tools.jackson.databind.json.JsonMapper
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.time.Duration
import java.util.concurrent.ExecutionException
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException

sealed interface SizeAnswer {
    data class Known(
        val bytes: Long,
    ) : SizeAnswer

    data object Missing : SizeAnswer

    data object Unknown : SizeAnswer
}

// Спрашивает размер до скачивания. Без ответа клонирование идёт дальше: лимиты следят и там
class GitHubSizeProbe(
    private val baseUri: URI,
    private val client: HttpClient,
    private val mapper: JsonMapper,
) {
    fun sizeOf(
        link: RepositoryLink,
        timeout: Duration,
    ): SizeAnswer {
        val request =
            HttpRequest
                .newBuilder(baseUri.resolve("/repos/${link.owner}/${link.name}"))
                .header("Accept", "application/vnd.github+json")
                .header("User-Agent", "codeopolis")
                .build()
        // Тайм-аут запроса в JDK действует только до заголовков, поэтому срок держится на ожидании
        val pending = client.sendAsync(request, HttpResponse.BodyHandlers.ofString())
        return try {
            val response = pending.get(timeout.toMillis(), TimeUnit.MILLISECONDS)
            when (response.statusCode()) {
                200 -> sizeFrom(response.body())

                // 301 отдаётся для переименованных, а за ними клонирование не ходит
                301, 404 -> SizeAnswer.Missing

                else -> SizeAnswer.Unknown
            }
        } catch (_: TimeoutException) {
            pending.cancel(true)
            SizeAnswer.Unknown
        } catch (_: ExecutionException) {
            SizeAnswer.Unknown
        }
    }

    private fun sizeFrom(body: String): SizeAnswer =
        try {
            val size = mapper.readTree(body).path("size")
            // GitHub считает размер в килобайтах
            if (size.isIntegralNumber) SizeAnswer.Known(size.asLong() * 1024) else SizeAnswer.Unknown
        } catch (_: JacksonException) {
            SizeAnswer.Unknown
        }
}
