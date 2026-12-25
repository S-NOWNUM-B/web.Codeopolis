package io.github.snownumb.codeopolis.api

import io.github.snownumb.codeopolis.domain.CloneRefusal
import io.github.snownumb.codeopolis.domain.Inspection
import io.github.snownumb.codeopolis.domain.Limit
import io.github.snownumb.codeopolis.domain.RepositoryInspector
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.TestConfiguration
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Import
import org.springframework.http.MediaType
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.post

@WebMvcTest(RepositoryController::class)
@Import(RepositoryControllerTest.Fake::class)
class RepositoryControllerTest(
    @param:Autowired private val mockMvc: MockMvc,
) {
    // Ссылка в запросе выбирает ответ подделки
    @TestConfiguration(proxyBeanMethods = false)
    class Fake {
        @Bean
        fun inspector() =
            RepositoryInspector { link ->
                when (link) {
                    "ok" -> Inspection.Accepted("main", 12)
                    "invalid" -> Inspection.Refused(CloneRefusal.InvalidLink)
                    "missing" -> Inspection.Refused(CloneRefusal.NotFound)
                    "empty" -> Inspection.Refused(CloneRefusal.Empty)
                    "big" -> Inspection.Refused(CloneRefusal.TooLarge(Limit.COMMITS))
                    "slow" -> Inspection.Refused(CloneRefusal.Timeout)
                    "down" -> Inspection.Refused(CloneRefusal.Unavailable)
                    "nofiles" -> Inspection.Refused(CloneRefusal.NoFiles)
                    else -> Inspection.Busy
                }
            }
    }

    private fun check(body: String) =
        mockMvc.post("/api/repositories/check") {
            contentType = MediaType.APPLICATION_JSON
            content = body
        }

    @Test
    fun `отдаёт ветку и число коммитов`() {
        check("""{"url": "ok"}""").andExpect {
            status { isOk() }
            jsonPath("$.branch") { value("main") }
            jsonPath("$.commits") { value(12) }
        }
    }

    @Test
    fun `называет причину отказа в problem json`() {
        listOf(
            Triple("invalid", 400, "INVALID_LINK"),
            Triple("missing", 404, "NOT_FOUND"),
            Triple("empty", 422, "EMPTY"),
            Triple("big", 422, "TOO_LARGE"),
            Triple("slow", 504, "TIMEOUT"),
            Triple("down", 502, "UNAVAILABLE"),
            Triple("busy", 429, "BUSY"),
            Triple("nofiles", 422, "NO_FILES"),
        ).forEach { (link, code, reason) ->
            check("""{"url": "$link"}""").andExpect {
                status { isEqualTo(code) }
                content { contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON) }
                jsonPath("$.reason") { value(reason) }
            }
        }
        check("""{"url": "big"}""").andExpect { jsonPath("$.limit") { value("COMMITS") } }
    }

    @Test
    fun `отклоняет тело без ссылки`() {
        check("{}").andExpect { status { isBadRequest() } }
    }
}
