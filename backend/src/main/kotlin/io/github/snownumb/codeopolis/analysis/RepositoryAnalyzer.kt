package io.github.snownumb.codeopolis.analysis

import io.github.snownumb.codeopolis.domain.City
import io.github.snownumb.codeopolis.domain.CloneRefusal
import io.github.snownumb.codeopolis.domain.CountedPaths
import io.github.snownumb.codeopolis.domain.FileSource
import io.github.snownumb.codeopolis.domain.HistoryBuilder
import io.github.snownumb.codeopolis.domain.HistoryLimits
import io.github.snownumb.codeopolis.domain.HistoryRefused
import io.github.snownumb.codeopolis.domain.Limit
import org.eclipse.jgit.errors.LargeObjectException
import org.eclipse.jgit.lib.Repository
import org.slf4j.LoggerFactory
import java.time.Clock
import java.time.Duration
import java.time.Instant

sealed interface AnalysisOutcome {
    data class Analyzed(
        val city: City,
    ) : AnalysisOutcome

    data class Refused(
        val reason: CloneRefusal,
    ) : AnalysisOutcome
}

fun interface AnalysisProgress {
    fun step(
        done: Int,
        total: Int,
    )
}

class RepositoryAnalyzer(
    private val sources: (Repository, Instant) -> FileSource,
    private val limits: HistoryLimits,
    private val timeout: Duration,
    private val clock: Clock,
) {
    private val logger = LoggerFactory.getLogger(javaClass)

    fun analyze(
        repository: Repository,
        progress: AnalysisProgress,
    ): AnalysisOutcome =
        try {
            AnalysisOutcome.Analyzed(build(repository, progress))
        } catch (refusal: HistoryRefused) {
            AnalysisOutcome.Refused(refusal.reason)
        } catch (_: LargeObjectException) {
            // Так JGit заворачивает нехватку памяти на дельте: это тот же размер репозитория
            logger.warn("Объект репозитория не поместился в память")
            AnalysisOutcome.Refused(CloneRefusal.TooLarge(Limit.SIZE))
        } catch (failure: Exception) {
            // Клон собран из чужих объектов, и JGit бросает на них не только IOException.
            // В тексте исключения бывают пути сервера и чужие данные, поэтому в лог идёт только класс
            logger.warn("Разбор не удался: {}", failure.javaClass.name)
            AnalysisOutcome.Refused(CloneRefusal.Unavailable)
        } catch (_: OutOfMemoryError) {
            // JGit разворачивает объект и дельту целиком: это размер репозитория, а не сбой сервера
            logger.warn("Разбору не хватило памяти")
            AnalysisOutcome.Refused(CloneRefusal.TooLarge(Limit.SIZE))
        }

    private fun build(
        repository: Repository,
        progress: AnalysisProgress,
    ): City {
        val source = sources(repository, clock.instant().plus(timeout))
        val builder = HistoryBuilder(limits, clock)
        var done = 0
        source.history(CountedPaths::isCounted) { step ->
            builder.add(step)
            progress.step(++done, source.length)
        }
        return builder.build()
    }
}
