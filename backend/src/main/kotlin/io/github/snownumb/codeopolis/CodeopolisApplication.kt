package io.github.snownumb.codeopolis

import org.springframework.boot.autoconfigure.SpringBootApplication
import org.springframework.boot.runApplication

@SpringBootApplication
class CodeopolisApplication

fun main(args: Array<String>) {
    runApplication<CodeopolisApplication>(*args)
}
