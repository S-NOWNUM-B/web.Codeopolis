package io.github.snownumb.codeopolis.analysis

import io.github.snownumb.codeopolis.domain.AnalysisJobs
import io.github.snownumb.codeopolis.domain.City
import io.github.snownumb.codeopolis.domain.CityStore
import io.github.snownumb.codeopolis.domain.CloneRefusal
import io.github.snownumb.codeopolis.domain.FailureReason
import io.github.snownumb.codeopolis.domain.JobState
import io.github.snownumb.codeopolis.domain.JobView
import io.github.snownumb.codeopolis.domain.Limit
import io.github.snownumb.codeopolis.domain.RepositoryLink
import io.github.snownumb.codeopolis.domain.Stage
import io.github.snownumb.codeopolis.domain.Submission
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeoutOrNull
import org.eclipse.jgit.lib.Constants
import org.eclipse.jgit.lib.Repository
import org.slf4j.LoggerFactory
import java.time.Duration
import java.time.Instant
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Semaphore
import java.util.concurrent.atomic.AtomicLong

sealed interface HeadOutcome {
    data class Found(
        val branch: String,
        val sha: String,
    ) : HeadOutcome

    data class Refused(
        val reason: CloneRefusal,
        // Репозиторий удалён или закрыт: только тогда стирается сохранённый город
        val gone: Boolean = false,
    ) : HeadOutcome
}

fun interface CloneProgress {
    fun step(
        stage: Stage,
        done: Int?,
        total: Int?,
    )
}

data class JobSettings(
    val checking: Int,
    val analyzing: Int,
    val retention: Duration,
    val maxFinished: Int,
)

// Задания живут в памяти: после рестарта идущий разбор теряется, а готовый город переживает его в базе
class AnalysisJobRunner(
    private val settings: JobSettings,
    private val head: (RepositoryLink) -> HeadOutcome,
    private val clone: (RepositoryLink, CloneProgress) -> CloneOutcome,
    private val analyze: (Repository, AnalysisProgress) -> AnalysisOutcome,
    private val store: CityStore,
    dispatcher: CoroutineDispatcher = Dispatchers.IO,
) : AnalysisJobs,
    AutoCloseable {
    private class Job {
        val state = MutableStateFlow<JobState>(JobState.Progress(Stage.CHECKING))

        // Порядковый номер завершения; null значит задание идёт
        @Volatile
        var finished: Long? = null

        fun at(
            stage: Stage,
            done: Int? = null,
            total: Int? = null,
        ) {
            state.value = JobState.Progress(stage, done, total)
        }
    }

    // Занятые заданием места. Освобождаются один раз, чем бы задание ни кончилось
    private inner class Places {
        private var onCheck = true
        private var onAnalysis = false

        fun leaveCheck() {
            if (!onCheck) return
            onCheck = false
            checking.release()
        }

        fun enterAnalysis(): Boolean {
            onAnalysis = analyzing.tryAcquire()
            return onAnalysis
        }

        fun release() {
            leaveCheck()
            if (!onAnalysis) return
            onAnalysis = false
            analyzing.release()
        }
    }

    private val logger = LoggerFactory.getLogger(javaClass)
    private val jobs = ConcurrentHashMap<String, Job>()
    private val checking = Semaphore(settings.checking)
    private val analyzing = Semaphore(settings.analyzing)
    private val finishedCount = AtomicLong()

    // JGit и драйвер базы блокируют поток, а падение одного задания не должно отменять остальные
    private val scope = CoroutineScope(SupervisorJob() + dispatcher)

    override fun submit(link: String): Submission {
        val repository = RepositoryLink.parse(link) ?: return Submission.InvalidLink
        val key = key(repository.owner, repository.name)
        var created: Job? = null
        var busy = false
        jobs.compute(key) { _, current ->
            when {
                current != null && current.finished == null -> {
                    current
                }

                else -> {
                    // До захвата места: сбой создания не должен его унести
                    val fresh = Job()
                    if (checking.tryAcquire()) fresh.also { created = it } else current.also { busy = true }
                }
            }
        }
        if (busy) return Submission.Busy
        created?.let { launch(key, repository, it) }
        return Submission.Accepted(repository.owner, repository.name)
    }

    override fun find(
        owner: String,
        name: String,
    ): JobView? {
        val job = jobs[key(owner, name)] ?: return null
        return JobView { timeout, condition ->
            runBlocking { withTimeoutOrNull(timeout.toMillis()) { job.state.first { condition(it) } } } ?: job.state.value
        }
    }

    override fun close() = scope.cancel()

    private fun key(
        owner: String,
        name: String,
    ) = "$owner/$name".lowercase()

    private fun launch(
        key: String,
        link: RepositoryLink,
        job: Job,
    ) {
        var launched = false
        try {
            scope.launch { run(key, link, job) }
            launched = true
        } finally {
            // Незапущенное задание некому завершить: без этого место и ключ заняты до рестарта
            if (!launched) {
                checking.release()
                finish(key, job, JobState.Failed(FailureReason.INTERNAL))
            }
        }
    }

    private fun run(
        key: String,
        link: RepositoryLink,
        job: Job,
    ) {
        val places = Places()
        var outcome: JobState.Finished = JobState.Failed(FailureReason.INTERNAL)
        try {
            outcome = process(link, job, places)
        } catch (_: OutOfMemoryError) {
            logger.warn("Заданию разбора не хватило памяти")
            outcome = failed(CloneRefusal.TooLarge(Limit.SIZE))
        } catch (failure: Throwable) {
            // В тексте исключения бывают пути сервера и чужие данные, поэтому в лог идёт только класс
            logger.warn("Задание разбора не удалось: {}", failure.javaClass.name)
        } finally {
            // Места раньше итога: получивший его клиент может сразу прислать ссылку снова
            places.release()
            finish(key, job, outcome)
        }
    }

    private fun process(
        link: RepositoryLink,
        job: Job,
        places: Places,
    ): JobState.Finished {
        val found =
            when (val answer = head(link)) {
                is HeadOutcome.Refused -> return withoutHead(link, answer)
                is HeadOutcome.Found -> answer
            }
        store.findCurrent(link, found.sha)?.let { return JobState.Done(it.analyzedAt, stale = false) }
        places.leaveCheck()
        // Очереди нет: занятые места разбора это отказ
        if (!places.enterAnalysis()) return JobState.Failed(FailureReason.BUSY)
        return build(link, job)
    }

    private fun withoutHead(
        link: RepositoryLink,
        answer: HeadOutcome.Refused,
    ): JobState.Finished {
        if (answer.gone) store.delete(link)
        // Сбой и срок значат, что GitHub не отвечает: тогда годится и несверенная копия
        val silent = answer.reason == CloneRefusal.Unavailable || answer.reason == CloneRefusal.Timeout
        val copy = if (silent) store.findStamp(link) else null
        return copy?.let { JobState.Done(it.analyzedAt, stale = true) } ?: failed(answer.reason)
    }

    private fun build(
        link: RepositoryLink,
        job: Job,
    ): JobState.Finished {
        job.at(Stage.DOWNLOADING)
        return when (val cloned = clone(link, job::at)) {
            is CloneOutcome.Refused -> {
                failed(cloned.reason)
            }

            is CloneOutcome.Cloned -> {
                cloned.use {
                    job.at(Stage.ANALYZING)
                    when (val analysis = analyze(it.repository) { done, total -> job.at(Stage.ANALYZING, done, total) }) {
                        is AnalysisOutcome.Refused -> failed(analysis.reason)
                        is AnalysisOutcome.Analyzed -> save(link, it.repository, analysis.city, job)
                    }
                }
            }
        }
    }

    private fun save(
        link: RepositoryLink,
        repository: Repository,
        city: City,
        job: Job,
    ): JobState.Finished {
        job.at(Stage.SAVING)
        // Голова и ветка берутся из клона: после сверки мог пройти push
        val branch = Repository.shortenRefName(repository.fullBranch)
        val sha = repository.resolve(Constants.HEAD).name
        store.save(link, branch, sha, city)?.let { return failed(it) }
        val analyzedAt = store.findStamp(link)?.analyzedAt ?: Instant.now()
        return JobState.Done(analyzedAt, stale = false)
    }

    private fun failed(reason: CloneRefusal): JobState.Failed =
        when (reason) {
            CloneRefusal.InvalidLink -> JobState.Failed(FailureReason.INVALID_LINK)
            CloneRefusal.NotFound -> JobState.Failed(FailureReason.NOT_FOUND)
            CloneRefusal.Empty -> JobState.Failed(FailureReason.EMPTY)
            CloneRefusal.NoFiles -> JobState.Failed(FailureReason.NO_FILES)
            is CloneRefusal.TooLarge -> JobState.Failed(FailureReason.TOO_LARGE, reason.limit)
            CloneRefusal.Timeout -> JobState.Failed(FailureReason.TIMEOUT)
            CloneRefusal.Unavailable -> JobState.Failed(FailureReason.UNAVAILABLE)
        }

    private fun finish(
        key: String,
        job: Job,
        outcome: JobState.Finished,
    ) {
        val number = finishedCount.incrementAndGet()
        job.finished = number
        job.state.value = outcome
        scope.launch {
            delay(settings.retention.toMillis())
            forget(key, number)
        }
        jobs.entries
            .mapNotNull { entry -> entry.value.finished?.let { entry.key to it } }
            .sortedByDescending { it.second }
            .drop(settings.maxFinished)
            .forEach { forget(it.first, it.second) }
    }

    // По номеру, а не по ключу: таймер прежнего задания не должен убрать новое
    private fun forget(
        key: String,
        number: Long,
    ) {
        jobs.computeIfPresent(key) { _, current -> current.takeIf { it.finished != number } }
    }
}
