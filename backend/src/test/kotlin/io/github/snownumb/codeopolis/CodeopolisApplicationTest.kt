package io.github.snownumb.codeopolis

import io.github.snownumb.codeopolis.analysis.RepositoryCloner
import io.github.snownumb.codeopolis.domain.CloneLimits
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Import
import org.springframework.http.MediaType
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RestController
import java.time.Duration

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration::class, CodeopolisApplicationTest.FailingController::class)
class CodeopolisApplicationTest(
    @param:Autowired private val mockMvc: MockMvc,
) {
    @Test
    fun `health is up with MongoDB`() {
        mockMvc.get("/actuator/health").andExpect {
            status { isOk() }
            jsonPath("$.status") { value("UP") }
        }
    }

    @Test
    fun `unknown path is returned as problem json`() {
        mockMvc.get("/missing").andExpect {
            status { isNotFound() }
            content { contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON) }
        }
    }

    @Test
    fun `unexpected error is returned as problem json without exception message`() {
        mockMvc.get("/test/failure").andExpect {
            status { isInternalServerError() }
            content { contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON) }
            jsonPath("$.detail") { doesNotExist() }
        }
    }

    @RestController
    class FailingController {
        @GetMapping("/test/failure")
        fun fail(): String = error("secret")
    }

    @Test
    fun `клонирование настроено на согласованные лимиты`(
        @Autowired limits: CloneLimits,
        @Autowired cloner: RepositoryCloner,
    ) {
        assertEquals(CloneLimits(200L * 1024 * 1024, 10_000, 20_000, 32, Duration.ofMinutes(2)), limits)
    }
}
