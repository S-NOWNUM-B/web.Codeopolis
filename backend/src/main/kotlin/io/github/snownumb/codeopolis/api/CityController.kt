package io.github.snownumb.codeopolis.api

import io.github.snownumb.codeopolis.domain.CityStore
import io.github.snownumb.codeopolis.domain.FailureReason
import io.github.snownumb.codeopolis.domain.RepositoryLink
import jakarta.servlet.http.HttpServletResponse
import org.springframework.http.CacheControl
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.context.request.WebRequest
import org.springframework.web.util.UriUtils
import java.time.Instant

@RestController
@RequestMapping("/api/cities")
class CityController(
    private val store: CityStore,
) {
    @GetMapping("/{owner}/{name}")
    fun city(
        @PathVariable owner: String,
        @PathVariable name: String,
        request: WebRequest,
        response: HttpServletResponse,
    ): ResponseEntity<Any>? {
        val link = RepositoryLink.parse("https://github.com/$owner/$name") ?: return notFound()
        val stamp = store.findStamp(link) ?: return notFound()
        // Сверка до чтения города: ради 304 мегабайты из базы не нужны
        if (request.checkNotModified(etag(stamp.headSha, stamp.analyzedAt))) {
            response.setHeader(HttpHeaders.CACHE_CONTROL, CacheControl.noCache().headerValue)
            return null
        }
        val city = store.findReadable(link) ?: return notFound()
        return ResponseEntity
            .ok()
            .contentType(MediaType.APPLICATION_JSON)
            .header(HttpHeaders.CONTENT_ENCODING, "gzip")
            .header("X-City-Name", encoded(city.name))
            .header("X-City-Branch", encoded(city.branch))
            .header("X-City-Head", city.headSha)
            .header("X-City-Analyzed-At", city.analyzedAt.toString())
            .eTag(etag(city.headSha, city.analyzedAt))
            .cacheControl(CacheControl.noCache())
            .body(city.payload)
    }

    private fun notFound() = problem(HttpStatus.NOT_FOUND, FailureReason.NOT_FOUND.name)

    private fun etag(
        headSha: String,
        analyzedAt: Instant,
    ) = "\"$headSha-${analyzedAt.toEpochMilli()}\""

    // В заголовке только ASCII, а имя ветки бывает любым
    private fun encoded(value: String) = UriUtils.encode(value, Charsets.UTF_8)
}
