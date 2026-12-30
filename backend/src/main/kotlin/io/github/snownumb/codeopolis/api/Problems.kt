package io.github.snownumb.codeopolis.api

import org.springframework.http.HttpStatus
import org.springframework.http.ProblemDetail
import org.springframework.http.ResponseEntity

internal fun problem(
    status: HttpStatus,
    reason: String,
): ResponseEntity<Any> {
    val body = ProblemDetail.forStatus(status)
    body.setProperty("reason", reason)
    return ResponseEntity.of(body).build()
}
