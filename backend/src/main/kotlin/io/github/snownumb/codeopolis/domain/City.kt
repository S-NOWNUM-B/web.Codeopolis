package io.github.snownumb.codeopolis.domain

// Шаги и участки адресуются номерами: так город меньше в хранении и отдаче
data class City(
    val authors: List<String>,
    val steps: List<Step>,
    val buildings: List<Building>,
)

data class Step(
    val time: Long,
    val authors: List<Int>,
    val renamesIncomplete: Boolean,
)

data class Building(
    val paths: List<PathAt>,
    val events: List<Event>,
)

data class PathAt(
    val step: Int,
    val path: String,
)

// value это число строк или один из отрицательных признаков
data class Event(
    val step: Int,
    val value: Int,
) {
    companion object {
        const val REMOVED = -1
        const val BINARY = -2
        const val UNCOUNTED = -3
    }
}
