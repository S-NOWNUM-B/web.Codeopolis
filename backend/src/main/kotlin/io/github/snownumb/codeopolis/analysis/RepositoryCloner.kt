package io.github.snownumb.codeopolis.analysis

import io.github.snownumb.codeopolis.domain.CloneLimits
import io.github.snownumb.codeopolis.domain.CloneRefusal
import io.github.snownumb.codeopolis.domain.Limit
import io.github.snownumb.codeopolis.domain.RepositoryLink
import org.eclipse.jgit.api.Git
import org.eclipse.jgit.api.TransportConfigCallback
import org.eclipse.jgit.lib.Constants
import org.eclipse.jgit.lib.Repository
import org.eclipse.jgit.revwalk.RevTree
import org.eclipse.jgit.revwalk.RevWalk
import org.eclipse.jgit.transport.HttpTransport
import org.eclipse.jgit.treewalk.TreeWalk
import org.slf4j.LoggerFactory
import java.nio.file.Files
import java.nio.file.Path
import java.time.Clock
import java.time.Duration
import java.time.Instant

sealed interface CloneOutcome {
    // Владелец обязан закрыть клон: вместе с ним удаляется папка
    class Cloned(
        private val git: Git,
        val directory: Path,
    ) : CloneOutcome,
        AutoCloseable {
        val repository: Repository get() = git.repository

        override fun close() {
            git.close()
            directory.toFile().deleteRecursively()
        }
    }

    data class Refused(
        val reason: CloneRefusal,
    ) : CloneOutcome
}

class RepositoryCloner(
    private val limits: CloneLimits,
    private val probe: GitHubSizeProbe,
    private val workDir: Path,
    private val clock: Clock,
    private val remote: (RepositoryLink) -> String,
) {
    private val logger = LoggerFactory.getLogger(javaClass)

    // Убитый процесс не выполняет finally и оставляет клон на диске. Экземпляр приложения один
    fun dropLeftovers() {
        if (!Files.isDirectory(workDir)) return
        Files.newDirectoryStream(workDir, "clone-*").use { leftovers ->
            leftovers.forEach { it.toFile().deleteRecursively() }
        }
    }

    fun clone(input: String): CloneOutcome {
        val link = RepositoryLink.parse(input) ?: return refused(CloneRefusal.InvalidLink)
        val deadline = clock.instant().plus(limits.timeout)
        when (val size = probe.sizeOf(link, minOf(limits.timeout, PROBE_TIMEOUT))) {
            SizeAnswer.Missing -> return refused(CloneRefusal.NotFound)
            is SizeAnswer.Known -> if (size.bytes > limits.maxBytes) return tooLarge(Limit.SIZE)
            SizeAnswer.Unknown -> Unit
        }
        return download(remote(link), deadline)
    }

    private fun download(
        url: String,
        deadline: Instant,
    ): CloneOutcome {
        // У списка ссылок свой малый запас: JGit целиком складывает его в память
        val refs = CloneBudget(minOf(limits.maxBytes, MAX_REFS_BYTES), deadline, clock)
        val pack = CloneBudget(limits.maxBytes, deadline, clock)

        Files.createDirectories(workDir)
        val directory = Files.createTempDirectory(workDir, "clone-")
        var result: CloneOutcome? = null
        try {
            result = fetch(url, directory, refs, pack)
        } catch (failure: Exception) {
            // JGit бросает разное и заворачивает причину, поэтому смотрим на то, что запомнил запас
            result = refused(explain(failure, refs, pack))
        } catch (failure: OutOfMemoryError) {
            // JGit разворачивает объект и дельту целиком, а предела на объект при клонировании нет
            logger.warn("Репозитория не хватило памяти", failure)
            result = tooLarge(Limit.SIZE)
        } finally {
            if (result !is CloneOutcome.Cloned) directory.toFile().deleteRecursively()
        }
        return checkNotNull(result)
    }

    private fun fetch(
        url: String,
        directory: Path,
        refs: CloneBudget,
        budget: CloneBudget,
    ): CloneOutcome {
        val branch = defaultBranch(url, transport(url, refs)) ?: return refused(CloneRefusal.Empty)
        if (budget.expired()) return refused(CloneRefusal.Timeout)

        val git =
            Git
                .cloneRepository()
                .setURI(url)
                .setDirectory(directory.toFile())
                .setBare(true)
                .setCloneAllBranches(false)
                .setBranchesToClone(listOf(branch))
                .setBranch(branch)
                .setNoTags()
                .setTimeout(SOCKET_TIMEOUT_SECONDS)
                .setTransportConfigCallback(transport(url, budget))
                .setProgressMonitor(DeadlineMonitor(budget))
                .call()

        var accepted = false
        try {
            val refusal = inspect(git.repository, directory, budget)
            if (refusal != null) return refused(refusal)
            accepted = true
            return CloneOutcome.Cloned(git, directory)
        } finally {
            if (!accepted) git.close()
        }
    }

    private fun transport(
        url: String,
        budget: CloneBudget,
    ) = guarded(url, GuardedConnectionFactory("$url/", budget, HttpTransport.getConnectionFactory()))

    // null означает репозиторий без коммитов: сервер не называет ветку HEAD
    private fun defaultBranch(
        url: String,
        transport: TransportConfigCallback,
    ): String? {
        val refs =
            Git
                .lsRemoteRepository()
                .setRemote(url)
                .setTimeout(SOCKET_TIMEOUT_SECONDS)
                .setTransportConfigCallback(transport)
                .callAsMap()
        val head = refs[Constants.HEAD] ?: return null
        if (head.isSymbolic) return head.target.name
        return refs.values
            .firstOrNull { it.name.startsWith(Constants.R_HEADS) && it.objectId == head.objectId }
            ?.name
    }

    private fun inspect(
        repository: Repository,
        directory: Path,
        budget: CloneBudget,
    ): CloneRefusal? {
        if (sizeOf(directory) > limits.maxBytes) return CloneRefusal.TooLarge(Limit.SIZE)
        val head = repository.resolve(Constants.HEAD) ?: return CloneRefusal.Empty

        RevWalk(repository).use { walk ->
            // Иначе тексты всех пройденных коммитов остаются в памяти
            walk.isRetainBody = false
            val tip = walk.parseCommit(head)
            walk.markStart(tip)
            var commits = 0
            for (commit in walk) {
                if (++commits > limits.maxCommits) return CloneRefusal.TooLarge(Limit.COMMITS)
                if (budget.expired()) return CloneRefusal.Timeout
            }
            return inspectFiles(repository, tip.tree, budget)
        }
    }

    // Обход ручной: рекурсивный TreeWalk проходит папки внутри next(), и лимиты их не видят
    private fun inspectFiles(
        repository: Repository,
        tree: RevTree,
        budget: CloneBudget,
    ): CloneRefusal? {
        TreeWalk(repository).use { walk ->
            walk.addTree(tree)
            var files = 0
            var folders = 0
            while (walk.next()) {
                if (budget.expired()) return CloneRefusal.Timeout
                if (walk.isSubtree) {
                    if (++folders > limits.maxFiles) return CloneRefusal.TooLarge(Limit.FILES)
                    if (walk.depth >= limits.maxDepth) return CloneRefusal.TooLarge(Limit.DEPTH)
                    walk.enterSubtree()
                } else if (++files > limits.maxFiles) {
                    return CloneRefusal.TooLarge(Limit.FILES)
                }
            }
        }
        return null
    }

    private fun sizeOf(directory: Path): Long =
        directory
            .toFile()
            .walk()
            .filter { it.isFile }
            .sumOf { it.length() }

    private fun explain(
        failure: Exception,
        vararg budgets: CloneBudget,
    ): CloneRefusal {
        budgets.firstNotNullOfOrNull { it.exceeded }?.let { return it }
        if (budgets.any { it.expired() }) return CloneRefusal.Timeout
        if (budgets.any { it.lastStatus in NOT_FOUND_STATUSES }) return CloneRefusal.NotFound
        logger.warn("Клонирование не удалось", failure)
        return CloneRefusal.Unavailable
    }

    private fun refused(reason: CloneRefusal) = CloneOutcome.Refused(reason)

    private fun tooLarge(limit: Limit) = refused(CloneRefusal.TooLarge(limit))

    private companion object {
        val PROBE_TIMEOUT: Duration = Duration.ofSeconds(10)
        const val SOCKET_TIMEOUT_SECONDS = 30
        const val MAX_REFS_BYTES = 16L * 1024 * 1024

        // Без учётных данных GitHub отвечает 401 и на приватный, и на несуществующий репозиторий,
        // а переехавший отдаёт перенаправление, за которым охрана не пускает
        val NOT_FOUND_STATUSES = setOf(301, 302, 303, 307, 308, 401, 403, 404)
    }
}
