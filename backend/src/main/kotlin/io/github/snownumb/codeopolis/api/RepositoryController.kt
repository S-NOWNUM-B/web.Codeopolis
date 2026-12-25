package io.github.snownumb.codeopolis.api

import io.github.snownumb.codeopolis.domain.CloneRefusal
import io.github.snownumb.codeopolis.domain.Inspection
import io.github.snownumb.codeopolis.domain.RepositoryInspector
import org.springframework.http.HttpStatus
import org.springframework.http.ProblemDetail
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController

data class CheckRequest(
    val url: String,
)

data class CheckResponse(
    val branch: String,
    val commits: Int,
)

@RestController
@RequestMapping("/api/repositories")
class RepositoryController(
    private val inspector: RepositoryInspector,
) {
    // Только JSON: чужая страница не отправит такой запрос без разрешения CORS
    @PostMapping("/check", consumes = ["application/json"])
    fun check(
        @RequestBody request: CheckRequest,
    ): ResponseEntity<Any> =
        when (val inspection = inspector.inspect(request.url)) {
            is Inspection.Accepted -> ResponseEntity.ok(CheckResponse(inspection.branch, inspection.commits))
            is Inspection.Refused -> refused(inspection.reason)
            Inspection.Busy -> problem(HttpStatus.TOO_MANY_REQUESTS, "BUSY")
        }

    private fun refused(reason: CloneRefusal) =
        when (reason) {
            CloneRefusal.InvalidLink -> problem(HttpStatus.BAD_REQUEST, "INVALID_LINK")
            CloneRefusal.NotFound -> problem(HttpStatus.NOT_FOUND, "NOT_FOUND")
            CloneRefusal.Empty -> problem(HttpStatus.UNPROCESSABLE_CONTENT, "EMPTY")
            CloneRefusal.NoFiles -> problem(HttpStatus.UNPROCESSABLE_CONTENT, "NO_FILES")
            is CloneRefusal.TooLarge -> problem(HttpStatus.UNPROCESSABLE_CONTENT, "TOO_LARGE", reason.limit.name)
            CloneRefusal.Timeout -> problem(HttpStatus.GATEWAY_TIMEOUT, "TIMEOUT")
            CloneRefusal.Unavailable -> problem(HttpStatus.BAD_GATEWAY, "UNAVAILABLE")
        }

    private fun problem(
        status: HttpStatus,
        reason: String,
        limit: String? = null,
    ): ResponseEntity<Any> {
        val body = ProblemDetail.forStatus(status)
        body.setProperty("reason", reason)
        limit?.let { body.setProperty("limit", it) }
        return ResponseEntity.of(body).build()
    }
}
