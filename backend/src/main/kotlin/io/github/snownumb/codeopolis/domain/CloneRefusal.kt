package io.github.snownumb.codeopolis.domain

// Причина отказа без деталей сервера: её увидит пользователь
sealed interface CloneRefusal {
    data object InvalidLink : CloneRefusal

    data object NotFound : CloneRefusal

    data object Empty : CloneRefusal

    data class TooLarge(
        val limit: Limit,
    ) : CloneRefusal

    data object Timeout : CloneRefusal

    data object Unavailable : CloneRefusal
}
