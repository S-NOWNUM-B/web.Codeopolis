package io.github.snownumb.codeopolis.analysis

import io.github.snownumb.codeopolis.domain.Inspection
import io.github.snownumb.codeopolis.domain.RepositoryInspector
import org.eclipse.jgit.lib.Constants
import org.eclipse.jgit.lib.Repository
import org.eclipse.jgit.revwalk.RevWalk
import java.util.concurrent.Semaphore

class CloningInspector(
    concurrent: Int,
    private val clone: (String) -> CloneOutcome,
) : RepositoryInspector {
    private val places = Semaphore(concurrent)

    override fun inspect(link: String): Inspection {
        if (!places.tryAcquire()) return Inspection.Busy
        try {
            return when (val outcome = clone(link)) {
                is CloneOutcome.Refused -> {
                    Inspection.Refused(outcome.reason)
                }

                is CloneOutcome.Cloned -> {
                    outcome.use { Inspection.Accepted(Repository.shortenRefName(it.repository.fullBranch), count(it.repository)) }
                }
            }
        } finally {
            places.release()
        }
    }

    // Число уже ограничено лимитом клонирования
    private fun count(repository: Repository): Int =
        RevWalk(repository).use { walk ->
            walk.isRetainBody = false
            walk.markStart(walk.parseCommit(repository.resolve(Constants.HEAD)))
            walk.count()
        }
}
