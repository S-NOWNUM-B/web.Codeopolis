package io.github.snownumb.codeopolis.domain

sealed interface Inspection {
    data class Accepted(
        val branch: String,
        val commits: Int,
    ) : Inspection

    data class Refused(
        val reason: CloneRefusal,
    ) : Inspection

    // Все места для разбора заняты: клон дорогой, очереди пока нет
    data object Busy : Inspection
}

// Граница между HTTP и разбором: api не знает про JGit
fun interface RepositoryInspector {
    fun inspect(link: String): Inspection
}
