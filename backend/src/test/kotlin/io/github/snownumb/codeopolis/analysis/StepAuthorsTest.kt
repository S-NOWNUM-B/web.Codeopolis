package io.github.snownumb.codeopolis.analysis

import io.github.snownumb.codeopolis.domain.CloneRefusal
import io.github.snownumb.codeopolis.domain.HistoryRefused
import io.github.snownumb.codeopolis.domain.Limit
import io.github.snownumb.codeopolis.domain.Person
import org.eclipse.jgit.lib.ObjectId
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertThrows
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.io.TempDir
import java.nio.file.Path
import java.time.Clock
import java.time.Instant
import java.time.ZoneId
import java.time.ZoneOffset

class StepAuthorsTest {
    @TempDir
    lateinit var root: Path

    private lateinit var sample: SampleRepository

    @BeforeEach
    fun create() {
        sample = SampleRepository(root)
    }

    @AfterEach
    fun close() = sample.close()

    private fun commit(
        name: String,
        vararg parents: ObjectId,
        email: String = "$name@x",
        message: String = "commit",
        time: Long = 0,
    ) = sample.commit(emptyMap(), *parents, time = time, name = name, email = email, message = message)

    private fun person(name: String) = Person(name, "$name@x")

    private fun authors(
        vararg chain: ObjectId,
        maxAuthors: Int = 100,
    ): List<List<Person>> =
        StepAuthors(sample.repository, chain.toList(), Instant.MAX, Clock.systemUTC(), maxAuthors).use { authors ->
            chain.indices.map { authors.of(it) }
        }

    @Test
    fun `у мержа авторы коммитов влитой ветки, не сам мерж`() {
        val first = commit("a")
        val side = commit("b", commit("c", first))
        val merge = commit("m", first, side)

        assertEquals(listOf(listOf(person("a")), listOf(person("c"), person("b"))), authors(first, merge))
    }

    @Test
    fun `коммит приписывается одному, самому раннему шагу`() {
        val first = commit("a")
        val early = commit("b", first)
        val merge = commit("m", first, early)
        val late = commit("c", early)
        val again = commit("m", merge, late)

        assertEquals(listOf(listOf(person("b")), listOf(person("c"))), authors(first, merge, again).drop(1))
    }

    @Test
    fun `обратный мерж основной ветки в рабочую не дублирует авторов`() {
        val first = commit("a")
        val main = commit("b", first)
        val work = commit("c", first)
        val back = commit("m", work, main)
        val top = commit("d", back)
        val merge = commit("m", main, top)

        assertEquals(
            listOf(listOf(person("a")), listOf(person("b")), listOf(person("c"), person("d"))),
            authors(first, main, merge),
        )
    }

    @Test
    fun `без других авторов берётся автор мержа`() {
        val first = commit("a")
        val second = commit("b", first)
        val merge = commit("m", second, first)

        assertEquals(listOf(person("m")), authors(first, second, merge).last())
    }

    @Test
    fun `порядок от ранних коммитов к поздним, а не по датам, имя самое позднее`() {
        val first = commit("a")
        val old = commit("Старое", first, email = "b@x", time = 3000)
        val other = commit("c", old, time = 2000)
        val fresh = commit("Новое", other, email = "B@X", time = 1000)
        val merge = commit("m", first, fresh)

        assertEquals(listOf(Person("Новое", "B@X"), person("c")), authors(first, merge).last())
    }

    @Test
    fun `соавторы из Co-authored-by добавляются`() {
        val message =
            "тема\n\nтекст\n\n" +
                "co-authored-by: Второй Автор <two@x>\n" +
                "Co-Authored-By: Третий <three@x>\n" +
                "Co-authored-by: без адреса\n" +
                "Signed-off-by: Четвёртый <four@x>\n"
        val first = commit("a", message = message)

        assertEquals(
            listOf(person("a"), Person("Второй Автор", "two@x"), Person("Третий", "three@x")),
            authors(first).single(),
        )
    }

    @Test
    fun `автор с непредставимой датой не теряется`() {
        val tree = sample.tree(emptyList())
        val line = "a <a@x> 99999999999999999 +0000"
        val id = sample.commitRaw("tree ${tree.name}\nauthor $line\ncommitter $line\n\ncommit")

        assertEquals(listOf(person("a")), authors(id).single())
    }

    private fun raw(headers: String) = sample.commitRaw("tree ${sample.tree(emptyList()).name}\n$headers")

    private val ident = "a <a@x> 0 +0000"

    @Test
    fun `коммит без пустой строки после заголовков не роняет разбор`() {
        val ended = raw("author $ident\ncommitter $ident\n")
        val cut = raw("author $ident\ncommitter $ident")

        assertEquals(listOf(person("a")), authors(ended).single())
        assertEquals(listOf(person("a")), authors(cut).single())
    }

    @Test
    fun `нет строки автора или она сломана, разбор не падает`() {
        val empty = listOf("committer $ident\n\ncommit", "author \n", "author a <\n", "\n", "x")

        empty.forEach { assertEquals(emptyList<Person>(), authors(raw(it)).single(), it) }
        // Без «<» JGit берёт адресом следующую строку: имя остаётся, адрес нужен только для склейки
        assertEquals("a", authors(raw("author a\ncommitter c\n\ncommit")).single().single().name)
    }

    @Test
    fun `неизвестная кодировка и оборванный трейлер не роняют разбор`() {
        val headers = "author $ident\ncommitter $ident\nencoding ???\n"
        val tails = listOf("", "\n", "\nCo-authored-by:", "\nт\n\nCo-authored-by:", "\nт\n\nCo-authored-by: n <")

        tails.forEach { assertEquals(listOf(person("a")), authors(raw(headers + it)).single(), it) }
    }

    @Test
    fun `длинные имя и адрес не хранятся целиком, разные адреса не склеиваются`() {
        val email = "e".repeat(100_000)
        val message = "тема\n\nCo-authored-by: n <${email}1>\nCo-authored-by: n <${email}2>\n"
        val first = commit("n".repeat(100_000), email = "a@x", message = message)

        val people = authors(first).single()

        assertEquals(3, people.map { it.email }.distinct().size)
        assertEquals(1024, people.first().name.length)
        assertEquals(64, people.last().email.length)
    }

    @Test
    fun `у коммита больше мегабайта трейлеры не читаются, автор остаётся`() {
        val message = "тема\n\n" + "x".repeat(1024 * 1024) + "\n\nCo-authored-by: n <n@x>\n"
        val first = commit("a", message = message)

        assertEquals(listOf(person("a")), authors(first).single())
    }

    @Test
    fun `людей в шаге сверх предела это отказ`() {
        val message = "тема\n\n" + (1..3).joinToString("") { "Co-authored-by: n <$it@x>\n" }
        val first = commit("a", message = message)

        val refusal = assertThrows(HistoryRefused::class.java) { authors(first, maxAuthors = 3) }

        assertEquals(CloneRefusal.TooLarge(Limit.AUTHORS), refusal.reason)
    }

    @Test
    fun `истёкший срок обрывает обход влитой ветки`() {
        val first = commit("a")
        val merge = commit("m", first, commit("b", first))
        var now = Instant.EPOCH
        val clock =
            object : Clock() {
                override fun instant(): Instant = now

                override fun getZone() = ZoneOffset.UTC

                override fun withZone(zone: ZoneId?) = this
            }

        StepAuthors(sample.repository, listOf(first, merge), Instant.EPOCH.plusSeconds(1), clock, 100).use { authors ->
            authors.of(0)
            now = Instant.MAX
            val refusal = assertThrows(HistoryRefused::class.java) { authors.of(1) }
            assertEquals(CloneRefusal.Timeout, refusal.reason)
        }
    }
}
