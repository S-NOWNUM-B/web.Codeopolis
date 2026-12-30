package io.github.snownumb.codeopolis.domain

import java.time.Duration
import java.time.Instant

enum class Stage {
    CHECKING,
    DOWNLOADING,
    RESOLVING,
    ANALYZING,
    SAVING,
}

enum class FailureReason {
    INVALID_LINK,
    NOT_FOUND,
    EMPTY,
    NO_FILES,
    TOO_LARGE,
    TIMEOUT,
    UNAVAILABLE,
    BUSY,
    JOB_GONE,
    INTERNAL,
}

sealed interface JobState {
    data class Progress(
        val stage: Stage,
        val done: Int? = null,
        val total: Int? = null,
    ) : JobState

    sealed interface Finished : JobState

    data class Done(
        val analyzedAt: Instant,
        // Город отдан из базы без сверки с GitHub
        val stale: Boolean,
    ) : Finished

    data class Failed(
        val reason: FailureReason,
        // Только у TOO_LARGE
        val limit: Limit? = null,
    ) : Finished
}

sealed interface Submission {
    data class Accepted(
        val owner: String,
        val name: String,
    ) : Submission

    data object InvalidLink : Submission

    // Заняты все места сверки
    data object Busy : Submission
}

// Наблюдение за одним заданием. Состояние читается из самого задания, поэтому итог
// не может пройти мимо того, кто подписался позже него
fun interface JobView {
    // Первое состояние, подходящее под условие, а по истечении срока то, что есть
    fun await(
        timeout: Duration,
        condition: (JobState) -> Boolean,
    ): JobState
}

interface AnalysisJobs {
    // Создаёт задание или присоединяет к идущему по тому же репозиторию
    fun submit(link: String): Submission

    // null значит задания нет
    fun find(
        owner: String,
        name: String,
    ): JobView?
}
