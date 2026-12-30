package io.github.snownumb.codeopolis.api

import io.github.snownumb.codeopolis.domain.AnalysisJobs
import io.github.snownumb.codeopolis.domain.FailureReason
import io.github.snownumb.codeopolis.domain.Submission
import jakarta.servlet.http.HttpServletRequest
import org.springframework.boot.context.properties.EnableConfigurationProperties
import org.springframework.http.HttpMethod
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter

data class AnalysisRequest(
    val url: String,
)

data class AnalysisResponse(
    val owner: String,
    val name: String,
)

@RestController
@RequestMapping("/api/analyses")
@EnableConfigurationProperties(StreamProperties::class)
class AnalysisController(
    private val jobs: AnalysisJobs,
    properties: StreamProperties,
) {
    private val streams = JobStreams(properties)

    // Только JSON: чужая страница не отправит такой запрос без разрешения CORS
    @PostMapping(consumes = [MediaType.APPLICATION_JSON_VALUE])
    fun submit(
        @RequestBody request: AnalysisRequest,
        servletRequest: HttpServletRequest,
    ): ResponseEntity<Any> =
        // За прокси это адрес из X-Forwarded-For: подставляет его сервер и только от доверенного прокси
        when (val submission = jobs.submit(request.url, servletRequest.remoteAddr)) {
            is Submission.Accepted -> ResponseEntity.accepted().body(AnalysisResponse(submission.owner, submission.name))
            Submission.InvalidLink -> problem(HttpStatus.BAD_REQUEST, FailureReason.INVALID_LINK.name)
            Submission.Busy -> problem(HttpStatus.TOO_MANY_REQUESTS, FailureReason.BUSY.name)
        }

    @GetMapping("/{owner}/{name}/events", produces = [MediaType.TEXT_EVENT_STREAM_VALUE])
    fun events(
        @PathVariable owner: String,
        @PathVariable name: String,
        request: HttpServletRequest,
    ): ResponseEntity<SseEmitter> {
        val response =
            ResponseEntity
                .ok()
                // Без этого nginx копит поток в буфере
                .header("X-Accel-Buffering", "no")
        // HEAD попадает сюда же, а тело у него отбрасывается и уход клиента не виден: место держалось бы до конца
        if (request.method == HttpMethod.HEAD.name()) return response.contentType(MediaType.TEXT_EVENT_STREAM).build()
        return response.body(streams.open(jobs.find(owner, name)))
    }
}
