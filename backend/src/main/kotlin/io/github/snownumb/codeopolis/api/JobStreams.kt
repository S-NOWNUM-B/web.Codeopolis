package io.github.snownumb.codeopolis.api

import io.github.snownumb.codeopolis.domain.FailureReason
import io.github.snownumb.codeopolis.domain.JobState
import io.github.snownumb.codeopolis.domain.JobView
import org.springframework.boot.context.properties.ConfigurationProperties
import org.springframework.http.MediaType
import org.springframework.web.servlet.mvc.method.annotation.ResponseBodyEmitter
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter
import java.io.IOException
import java.time.Duration
import java.util.concurrent.Semaphore

@ConfigurationProperties("codeopolis.jobs.stream")
data class StreamProperties(
    val subscribers: Int,
    val interval: Duration,
    val heartbeat: Duration,
    val timeout: Duration,
)

// Каждому подписчику свой виртуальный поток: медленный клиент не тормозит разбор и остальных
internal class JobStreams(
    private val properties: StreamProperties,
) {
    private val places = Semaphore(properties.subscribers)

    // Отказы тоже идут потоком: ответ не 200 закрыл бы EventSource навсегда и без причины
    fun open(view: JobView?): SseEmitter {
        val emitter = SseEmitter(properties.timeout.toMillis())
        emitter.onTimeout { emitter.complete() }
        when {
            view == null -> refuse(emitter, FailureReason.JOB_GONE)
            !places.tryAcquire() -> refuse(emitter, FailureReason.BUSY)
            else -> start(view, emitter)
        }
        return emitter
    }

    private fun refuse(
        emitter: SseEmitter,
        reason: FailureReason,
    ) {
        emitter.send(event(JobState.Failed(reason)))
        emitter.complete()
    }

    private fun start(
        view: JobView,
        emitter: SseEmitter,
    ) {
        var started = false
        try {
            Thread.ofVirtual().name("job-events").start {
                try {
                    follow(view, emitter)
                } finally {
                    places.release()
                }
            }
            started = true
        } finally {
            if (!started) places.release()
        }
    }

    private fun follow(
        view: JobView,
        emitter: SseEmitter,
    ) {
        try {
            var sent: JobState? = null
            while (sent !is JobState.Finished) {
                val state = view.await(properties.heartbeat) { it != sent }
                if (state == sent) {
                    // Только отправка показывает, что клиент отключился
                    emitter.send(SseEmitter.event().comment(""))
                    continue
                }
                emitter.send(event(state))
                sent = state
                // Прореживание прогресса; итог прерывает паузу
                if (state !is JobState.Finished) view.await(properties.interval) { it is JobState.Finished }
            }
            emitter.complete()
        } catch (_: IOException) {
            // Клиент ушёл: запрос завершит контейнер, писать в лог нечего
        } catch (_: IllegalStateException) {
            // Поток уже закрыт по сроку или после обрыва
        }
    }

    private fun event(state: JobState): Set<ResponseBodyEmitter.DataWithMediaType> {
        val (name, data) =
            when (state) {
                is JobState.Progress -> {
                    "progress" to fields("stage" to state.stage, "done" to state.done, "total" to state.total)
                }

                is JobState.Done -> {
                    "done" to fields("analyzedAt" to state.analyzedAt, "stale" to state.stale)
                }

                is JobState.Failed -> {
                    "failed" to fields("reason" to state.reason, "limit" to state.limit)
                }
            }
        return SseEmitter
            .event()
            .name(name)
            .data(data, MediaType.APPLICATION_JSON)
            .build()
    }

    // Необязательные поля контракта не передаются вовсе, а не как null
    private fun fields(vararg pairs: Pair<String, Any?>) = pairs.filter { it.second != null }.toMap(LinkedHashMap())
}
