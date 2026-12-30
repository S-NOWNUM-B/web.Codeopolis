package io.github.snownumb.codeopolis.domain

import java.time.Clock
import java.util.Arrays

// Растёт при каждом изменении правил разбора: города прежней версии разбираются заново
const val PARSER_VERSION = 1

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

    // Пределы проверяются по ходу сборки: после неё память уже потрачена
    private val authors = Authors(limits.maxAuthors, limits.maxNameLength)

    // Значение равно ключу: цепочки путей и участки держат один экземпляр строки, иначе
    // переносы папки туда и обратно копят копии мимо предела на длину уникальных путей
    private val knownPaths = HashMap<String, String>()
    private var knownPathBytes = 0L
    private var records = 0
    private var authorRecords = 0

    fun add(step: SourceStep) {
        val index = steps.size
        var recorded = false
        val moved = HashMap<String, Plot>()

        // Сначала освобождаются старые пути: иначе смена типа и обмен именами перепутали бы участки
        for (change in step.changes) {
            when (change) {
                is FileChange.Removed -> {
                    val plot = live.remove(change.path) ?: continue
                    record(plot, Event(index, Event.REMOVED))
                    removed[knownPaths.getValue(change.path)] = plot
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
                        val to = addPath(plot, index, change.to)
                        live.put(to, plot)?.let { record(it, Event(index, Event.REMOVED)) }
                        change.content?.let { record(plot, Event(index, valueOf(it))) }
                    }
                }

                is FileChange.Removed -> {}
            }
            recorded = true
        }

        if (!recorded) return
        val people = authors.register(step.authors)
        // Номера авторов копятся по всей истории: счёт у них свой, а потолок тот же, что у событий
        authorRecords += people.size
        if (authorRecords > limits.maxEvents) refuse(Limit.EVENTS)
        steps += Step(timeOf(step.time), people, step.renamesIncomplete)
    }

    fun build(): City {
        if (steps.isEmpty()) throw HistoryRefused(CloneRefusal.NoFiles)
        return City(
            authors = authors.names(),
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
        val plot = live[path] ?: revive(path) ?: build(path, index)
        record(plot, Event(index, valueOf(content)))
    }

    private fun revive(path: String) = removed.remove(path)?.also { live[knownPaths.getValue(path)] = it }

    private fun build(
        path: String,
        index: Int,
    ) = Plot().also {
        live[addPath(it, index, path)] = it
        plots += it
    }

    private fun addPath(
        plot: Plot,
        step: Int,
        path: String,
    ): String {
        countRecord()
        val known = knownPaths[path]
        if (known == null) {
            val bytes = path.encodeToByteArray().size
            if (bytes > limits.maxPathLength) refuse(Limit.PATH_LENGTH)
            if (knownPaths.size >= limits.maxPaths) refuse(Limit.PATHS)
            knownPathBytes += bytes
            if (knownPathBytes > limits.maxPathBytes) refuse(Limit.PATHS_LENGTH)
            knownPaths[path] = path
        }
        val kept = known ?: path
        plot.paths += PathAt(step, kept)
        return kept
    }

    private fun record(
        plot: Plot,
        event: Event,
    ) {
        countRecord()
        plot.events += event
    }

    // События и записи цепочек путей делят один предел
    private fun countRecord() {
        if (records >= limits.maxEvents) refuse(Limit.EVENTS)
        records++
    }

    private fun refuse(limit: Limit): Nothing = throw HistoryRefused(CloneRefusal.TooLarge(limit))

    private fun valueOf(content: Content) =
        when (content) {
            is Content.Lines -> content.count
            Content.Binary -> Event.BINARY
            Content.Uncounted -> Event.UNCOUNTED
        }

    // Даты коммитов задаёт автор: подпись шага не убывает, не уходит в будущее и раньше 1970 года
    private fun timeOf(time: Long): Long {
        val previous = steps.lastOrNull()?.time
        if (time > startedAt) return previous ?: startedAt
        return maxOf(time, previous ?: 0)
    }
}
