package io.github.snownumb.codeopolis.storage

import io.github.snownumb.codeopolis.domain.Building
import io.github.snownumb.codeopolis.domain.City
import io.github.snownumb.codeopolis.domain.Event
import io.github.snownumb.codeopolis.domain.PathAt
import io.github.snownumb.codeopolis.domain.Step
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Test
import java.util.zip.GZIPInputStream

class CityPayloadTest {
    @Test
    fun `город пишется массивами, как в документе хранения`() {
        val city =
            City(
                authors = listOf("Анна"),
                steps = listOf(Step(1_700_000_000, listOf(0), false)),
                buildings = listOf(Building(listOf(PathAt(0, "a.kt")), listOf(Event(0, 10)))),
            )

        assertEquals(
            """{"authors":["Анна"],"steps":[[1700000000,[0],false]],"buildings":[{"paths":[[0,"a.kt"]],"events":[[0,10]]}]}""",
            GZIPInputStream(CityPayload.write(city).inputStream()).use { it.readBytes() }.decodeToString(),
        )
    }
}
