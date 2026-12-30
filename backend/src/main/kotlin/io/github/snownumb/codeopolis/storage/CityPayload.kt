package io.github.snownumb.codeopolis.storage

import io.github.snownumb.codeopolis.domain.City
import tools.jackson.databind.json.JsonMapper
import java.io.ByteArrayOutputStream
import java.util.zip.GZIPOutputStream

internal object CityPayload {
    // Растёт при изменении формы ниже: клиент не должен получить город, который не прочтёт
    const val VERSION = 1

    private val mapper = JsonMapper.builder().build()

    // Объекты шагов и событий заменены массивами ради объёма, поэтому domain пишется не напрямую
    fun write(city: City): ByteArray {
        val bytes = ByteArrayOutputStream()
        GZIPOutputStream(bytes).use { mapper.writeValue(it, shape(city)) }
        return bytes.toByteArray()
    }

    private fun shape(city: City) =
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
        )
}
