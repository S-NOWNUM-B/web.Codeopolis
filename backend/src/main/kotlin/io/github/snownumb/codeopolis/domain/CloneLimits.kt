package io.github.snownumb.codeopolis.domain

import java.time.Duration

// Сколько чужого репозитория сервер готов принять
data class CloneLimits(
    val maxBytes: Long,
    val maxCommits: Int,
    val maxFiles: Int,
    val maxDepth: Int,
    val timeout: Duration,
)

enum class Limit {
    SIZE,
    COMMITS,
    FILES,
    DEPTH,
    EVENTS,
    PATHS,
    PATHS_LENGTH,
    PATH_LENGTH,
    AUTHORS,
    CITY_SIZE,
}
