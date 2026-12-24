package io.github.snownumb.codeopolis.api

import org.springframework.http.HttpStatus
import org.springframework.http.ProblemDetail
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.RestControllerAdvice
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler

// Базовый класс отдаёт problem+json только для исключений самого MVC,
// без общего обработчика остальные ушли бы в /error в другом формате
@RestControllerAdvice
class ApiExceptionHandler : ResponseEntityExceptionHandler() {
    @ExceptionHandler(Exception::class)
    fun handleUnexpected(exception: Exception): ProblemDetail {
        logger.error("Необработанная ошибка запроса", exception)
        // Текст исключения в ответ не попадает: в нём могут быть строка подключения и пути сервера
        return ProblemDetail.forStatus(HttpStatus.INTERNAL_SERVER_ERROR)
    }
}
