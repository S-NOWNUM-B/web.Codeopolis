package io.github.snownumb.codeopolis.domain

import java.time.Clock
import java.util.Arrays

// Сколько истории сервер готов держать в памяти и в хранилище
data class HistoryLimits(
    val maxEvents: Int,
    val maxPaths: Int,
    val maxPathBytes: Long,
    val maxPathLength: Int,
    val maxAuthors: Int,
    val maxNameLength: Int,
)

class HistoryRefused(
    val reason: CloneRefusal,
) : RuntimeException()

// Собирает город по шагу за раз, чтобы не держать всю ленту изменений в памяти
class HistoryBuilder(
    private val limits: HistoryLimits,
    clock: Clock,
) {
    private class Plot {
        val paths = mutableListOf<PathAt>()
        val events = mutableListOf<Event>()
    }

    private val startedAt = clock.instant().epochSecond
    private val steps = mutableListOf<Step>()
    private val plots = mutableListOf<Plot>()

    // Участок закреплён за путём и после сноса: вернувшийся файл встаёт на прежнее место
    private val live = HashMap<String, Plot>()
    private val removed = HashMap<String, Plot>()

    fun add(step: SourceStep) {
        val index = steps.size
        var recorded = false
        val moved = HashMap<String, Plot>()

        // Сначала освобождаются старые пути: иначе смена типа и обмен именами перепутали бы участки
        for (change in step.changes) {
            when (change) {
                is FileChange.Removed -> {
                    val plot = live.remove(change.path) ?: continue
                    plot.events += Event(index, Event.REMOVED)
                    removed[change.path] = plot
                    recorded = true
                }

                is FileChange.Renamed -> {
                    live.remove(change.from)?.let { moved[change.from] = it }
                    removed.remove(change.from)
                }

                is FileChange.Added, is FileChange.Modified -> {}
            }
        }

        // Порядок новых зданий задаёт участки, поэтому он не должен зависеть от порядка источника
        // На одном пути переименование идёт раньше добавления: иначе новое здание тут же вытеснялось бы
        val placed =
            step.changes
                .sortedBy { it !is FileChange.Renamed }
                .mapNotNull { change -> target(change)?.let { it.encodeToByteArray() to change } }
                .sortedWith { left, right -> Arrays.compareUnsigned(left.first, right.first) }

        for ((_, change) in placed) {
            when (change) {
                is FileChange.Added -> {
                    write(change.path, change.content, index)
                }

                is FileChange.Modified -> {
                    write(change.path, change.content, index)
                }

                is FileChange.Renamed -> {
                    val plot = moved.remove(change.from)
                    if (plot == null) {
                        write(change.to, change.content ?: Content.Uncounted, index)
                    } else {
                        // Вытесненное здание сносится, иначе оно стояло бы в городе вечно
                        live.put(change.to, plot)?.let { it.events += Event(index, Event.REMOVED) }
                        plot.paths += PathAt(index, change.to)
                        change.content?.let { plot.events += Event(index, valueOf(it)) }
                    }
                }

                is FileChange.Removed -> {}
            }
            recorded = true
        }

        if (!recorded) return
        steps += Step(timeOf(step.time), emptyList(), step.renamesIncomplete)
    }

    fun build(): City {
        if (steps.isEmpty()) throw HistoryRefused(CloneRefusal.NoFiles)
        return City(
            authors = emptyList(),
            steps = steps.toList(),
            buildings = plots.map { Building(it.paths.toList(), it.events.toList()) },
        )
    }

    private fun target(change: FileChange) =
        when (change) {
            is FileChange.Added -> change.path
            is FileChange.Modified -> change.path
            is FileChange.Renamed -> change.to
            is FileChange.Removed -> null
        }

    // Повторный Added того же пути попадает на то же здание: разные байтовые имена дают одну строку
    private fun write(
        path: String,
        content: Content,
        index: Int,
    ) {
        val plot =
            live.getOrPut(path) {
                removed.remove(path) ?: Plot().also {
                    it.paths += PathAt(index, path)
                    plots += it
                }
            }
        plot.events += Event(index, valueOf(content))
    }

    private fun valueOf(content: Content) =
        when (content) {
            is Content.Lines -> content.count
            Content.Binary -> Event.BINARY
            Content.Uncounted -> Event.UNCOUNTED
        }

    // Даты коммитов задаёт автор: подпись шага не убывает и не уходит в будущее
    private fun timeOf(time: Long): Long {
        val previous = steps.lastOrNull()?.time
        if (time > startedAt) return previous ?: startedAt
        return maxOf(time, previous ?: time)
    }
}
