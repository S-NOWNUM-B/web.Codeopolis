package io.github.snownumb.codeopolis.analysis

import io.github.snownumb.codeopolis.domain.CloneRefusal
import io.github.snownumb.codeopolis.domain.HistoryRefused
import io.github.snownumb.codeopolis.domain.Limit
import io.github.snownumb.codeopolis.domain.Person
import org.eclipse.jgit.lib.ObjectId
import org.eclipse.jgit.lib.PersonIdent
import org.eclipse.jgit.lib.Repository
import org.eclipse.jgit.revwalk.FooterKey
import org.eclipse.jgit.revwalk.RevCommit
import org.eclipse.jgit.revwalk.RevWalk
import org.eclipse.jgit.util.RawParseUtils
import java.security.MessageDigest
import java.time.Clock
import java.time.DateTimeException
import java.time.Instant

// Авторы коммитов, впервые вошедших в основную ветку на шаге. Шаги спрашиваются по порядку цепочки
class StepAuthors(
    repository: Repository,
    private val chain: List<ObjectId>,
    private val deadline: Instant,
    private val clock: Clock,
    private val maxAuthors: Int,
) : AutoCloseable {
    // Тексты коммитов читаются по одному и сразу отпускаются
    private val walk = RevWalk(repository).apply { isRetainBody = false }

    // Цепочка помечена заранее: обход влитой ветки останавливается на ней
    private val visited = HashSet<ObjectId>(chain)

    private class Frame(
        val commit: RevCommit,
    ) {
        var next = 0
    }

    fun of(index: Int): List<Person> {
        // По адресу без учёта регистра: место остаётся от раннего коммита, имя от позднего
        val people = LinkedHashMap<String, Person>()
        val step = walk.lookupCommit(chain[index])
        walk.parseHeaders(step)

        // Обход в глубину без рекурсии: родитель отдаётся раньше потомка, даты не участвуют
        val open = mutableListOf(Frame(step))
        while (open.isNotEmpty()) {
            checkDeadline()
            val frame = open.last()
            if (frame.next < frame.commit.parentCount) {
                val parent = frame.commit.getParent(frame.next++)
                if (visited.add(parent)) {
                    walk.parseHeaders(parent)
                    open += Frame(parent)
                }
            } else {
                open.removeAt(open.lastIndex)
                if (frame.commit.parentCount < 2) collect(frame.commit, people)
            }
        }
        if (people.isEmpty()) collect(step, people)
        return people.values.toList()
    }

    override fun close() = walk.close()

    private fun collect(
        commit: RevCommit,
        people: MutableMap<String, Person>,
    ) {
        walk.parseBody(commit)
        try {
            author(commit)?.let { add(people, it.name, it.emailAddress) }
            for (line in footers(commit)) {
                if (!line.matches(CO_AUTHOR)) continue
                checkDeadline()
                val email = line.emailAddress?.trim()
                if (email.isNullOrEmpty()) continue
                val name =
                    line.value
                        .substringBefore('<')
                        .trim()
                add(people, name.ifEmpty { email }, email)
            }
        } finally {
            commit.disposeBody()
        }
    }

    // Без пустой строки после заголовков сообщения нет, а разбор трейлеров в JGit читает мимо буфера
    // Огромное сообщение из строк вида «a:b» дало бы миллионы объектов трейлеров
    private fun footers(commit: RevCommit) =
        if (commit.rawBuffer.size > MAX_TRAILERS_BYTES || RawParseUtils.commitMessage(commit.rawBuffer, 0) < 0) {
            emptyList()
        } else {
            commit.footerLines
        }

    private fun author(commit: RevCommit): PersonIdent? =
        try {
            commit.authorIdent
        } catch (_: DateTimeException) {
            // Дата вне диапазона Instant роняет разбор всей строки: читается только часть до конца адреса
            val raw = commit.rawBuffer
            val start = RawParseUtils.author(raw, 0)
            val end = RawParseUtils.nextLF(raw, RawParseUtils.nextLF(raw, start, '<'), '>')
            RawParseUtils.parsePersonIdent(raw.copyOfRange(start, end), 0)
        }

    // Имя и адрес задаёт чужой коммит и длина их не ограничена: целиком они в памяти не остаются
    private fun add(
        people: MutableMap<String, Person>,
        name: String,
        email: String,
    ) {
        val kept = if (email.length > MAX_EMAIL) digest(email.lowercase()) else email
        people[kept.lowercase()] = Person(name.take(MAX_NAME), kept)
        if (people.size > maxAuthors) throw HistoryRefused(CloneRefusal.TooLarge(Limit.AUTHORS))
    }

    // Хеш вместо обрезки: обрезанные адреса разных людей могли бы совпасть
    private fun digest(email: String) =
        MessageDigest
            .getInstance("SHA-256")
            .digest(email.encodeToByteArray())
            .toHexString()

    private fun checkDeadline() {
        if (!clock.instant().isBefore(deadline)) throw HistoryRefused(CloneRefusal.Timeout)
    }

    private companion object {
        val CO_AUTHOR = FooterKey("Co-authored-by")

        // Коммит крупнее даёт только автора: настоящие сообщения в разы меньше
        const val MAX_TRAILERS_BYTES = 1024 * 1024

        // Длиннее настоящий адрес не бывает
        const val MAX_EMAIL = 254

        // С запасом над пределом показа: до обрезки из имени ещё убираются домены
        const val MAX_NAME = 1024
    }
}
