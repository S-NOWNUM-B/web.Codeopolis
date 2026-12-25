package io.github.snownumb.codeopolis.analysis

import io.github.snownumb.codeopolis.domain.City
import tools.jackson.databind.json.JsonMapper

// Форма payload из документа хранения, нужна замеру и тесту формы
object CityJson {
    private val mapper = JsonMapper.builder().build()

    // Объекты и поля в payload заменены массивами, поэтому domain отдаётся не напрямую
    fun write(city: City): ByteArray =
        mapper.writeValueAsBytes(
            linkedMapOf(
                "authors" to city.authors,
                "steps" to city.steps.map { listOf(it.time, it.authors, it.renamesIncomplete) },
                "buildings" to
                    city.buildings.map { building ->
                        linkedMapOf(
                            "paths" to building.paths.map { listOf(it.step, it.path) },
                            "events" to building.events.map { listOf(it.step, it.value) },
                        )
                    },
            ),
        )
}
