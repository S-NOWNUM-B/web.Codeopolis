package io.github.snownumb.codeopolis.api

import io.github.snownumb.codeopolis.TestcontainersConfiguration
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.beans.factory.annotation.Qualifier
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.context.annotation.Import
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping
import org.yaml.snakeyaml.Yaml
import java.io.File

@SpringBootTest
@Import(TestcontainersConfiguration::class)
class OpenApiTest(
    @param:Autowired @param:Qualifier("requestMappingHandlerMapping")
    private val mappings: RequestMappingHandlerMapping,
) {
    @Test
    fun `адреса контракта совпадают с адресами приложения`() {
        val application =
            mappings.handlerMethods.keys
                .flatMap { info ->
                    info.methodsCondition.methods.flatMap { method -> info.patternValues.map { "${method.name} $it" } }
                }.filter { " /api/" in it }
                .toSortedSet()

        val contract = File("../docs/api/openapi.yaml").reader().use { Yaml().load<Map<String, Map<String, Map<String, Any>>>>(it) }
        val described =
            contract
                .getValue("paths")
                .flatMap { (path, operations) -> operations.keys.filter { it in METHODS }.map { "${it.uppercase()} $path" } }
                .toSortedSet()

        assertEquals(described, application)
    }

    private companion object {
        val METHODS = setOf("get", "post", "put", "patch", "delete")
    }
}
