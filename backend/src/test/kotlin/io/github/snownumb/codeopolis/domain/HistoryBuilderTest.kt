package io.github.snownumb.codeopolis.domain

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertSame
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.assertThrows
import java.time.Clock
import java.time.Instant
import java.time.ZoneOffset

class HistoryBuilderTest {
    private val now = 1_000_000L
    private val limits =
        HistoryLimits(
            maxEvents = 1_000_000,
            maxPaths = 50_000,
            maxPathBytes = 8L * 1024 * 1024,
            maxPathLength = 4096,
            maxAuthors = 10_000,
            maxNameLength = 200,
        )
    private var builder = builderWith(limits)

    private fun builderWith(limits: HistoryLimits) = HistoryBuilder(limits, Clock.fixed(Instant.ofEpochSecond(now), ZoneOffset.UTC))

    private fun step(
        vararg changes: FileChange,
        time: Long = 100,
        renamesIncomplete: Boolean = false,
        authors: List<Person> = emptyList(),
    ) = builder.add(SourceStep(time, authors, changes.toList(), renamesIncomplete))

    // Каждому шагу нужно изменение, иначе он не попадёт в ленту вместе с авторами
    private fun stepBy(vararg authors: Person) = step(added("a"), authors = authors.toList())

    private fun refused(
        limit: Limit,
        block: () -> Unit,
    ) = assertEquals(CloneRefusal.TooLarge(limit), assertThrows<HistoryRefused> { block() }.reason)

    private fun added(
        path: String,
        lines: Int = 10,
    ) = FileChange.Added(path, Content.Lines(lines))

    private fun events(vararg pairs: Pair<Int, Int>) = pairs.map { (step, value) -> Event(step, value) }

    private fun paths(vararg pairs: Pair<Int, String>) = pairs.map { (step, path) -> PathAt(step, path) }

    @Test
    fun `удалённый и вернувшийся файл получает прежний участок`() {
        step(added("a"))
        step(FileChange.Removed("a"))
        step(added("a", 3))

        val building = builder.build().buildings.single()

        assertEquals(paths(0 to "a"), building.paths)
        assertEquals(events(0 to 10, 1 to Event.REMOVED, 2 to 3), building.events)
    }

    @Test
    fun `новый файл на освобождённом переименованием пути это новое здание`() {
        step(added("a"))
        step(FileChange.Renamed("a", "b", null))
        step(added("a", 3))

        val buildings = builder.build().buildings

        assertEquals(2, buildings.size)
        assertEquals(paths(0 to "a", 1 to "b"), buildings[0].paths)
        assertEquals(paths(2 to "a"), buildings[1].paths)
    }

    @Test
    fun `переименование забывает здание, удалённое на прежнем пути`() {
        step(added("a"))
        step(FileChange.Removed("a"))
        step(added("x"))
        step(FileChange.Renamed("x", "a", null))
        step(FileChange.Renamed("a", "y", null))
        step(added("a"))

        assertEquals(3, builder.build().buildings.size)
    }

    @Test
    fun `переименование с неизвестного пути это новое здание`() {
        step(FileChange.Renamed("нет", "b", null))

        val building = builder.build().buildings.single()

        assertEquals(paths(0 to "b"), building.paths)
        assertEquals(events(0 to Event.UNCOUNTED), building.events)
    }

    @Test
    fun `переименование на занятый путь сносит вытесненное здание`() {
        step(added("a", 1), added("p", 2))
        step(FileChange.Renamed("a", "p", null))

        val buildings = builder.build().buildings

        assertEquals(paths(0 to "a", 1 to "p"), buildings[0].paths)
        assertEquals(events(0 to 2, 1 to Event.REMOVED), buildings[1].events)
    }

    @Test
    fun `добавление перед переименованием на тот же путь не оставляет лишнего здания`() {
        step(added("a"))
        step(added("p", 3), FileChange.Renamed("a", "p", null))

        val building = builder.build().buildings.single()

        assertEquals(paths(0 to "a", 1 to "p"), building.paths)
        assertEquals(events(0 to 10, 1 to 3), building.events)
    }

    @Test
    fun `добавление после переименования на тот же путь не оставляет лишнего здания`() {
        step(added("a"))
        step(FileChange.Renamed("a", "p", null), added("p", 3))

        val building = builder.build().buildings.single()

        assertEquals(paths(0 to "a", 1 to "p"), building.paths)
        assertEquals(events(0 to 10, 1 to 3), building.events)
    }

    @Test
    fun `удаление и добавление одного пути в шаге применяются по порядку`() {
        step(added("a"))
        step(added("a", 1), FileChange.Removed("a"))

        val building = builder.build().buildings.single()

        assertEquals(events(0 to 10, 1 to Event.REMOVED, 1 to 1), building.events)
    }

    @Test
    fun `обмен путями сохраняет участки`() {
        step(added("a", 1), added("b", 2))
        step(FileChange.Renamed("a", "b", null), FileChange.Renamed("b", "a", null))

        val buildings = builder.build().buildings

        assertEquals(paths(0 to "a", 1 to "b"), buildings[0].paths)
        assertEquals(paths(0 to "b", 1 to "a"), buildings[1].paths)
    }

    // U+FF61 по байтам UTF-8 меньше эмодзи, а по единицам UTF-16 больше
    @Test
    fun `новые здания одного шага идут по пути побайтно`() {
        step(added("😀"), added("b"), added("｡"), added("B"))

        val order =
            builder.build().buildings.map {
                it.paths
                    .single()
                    .path
            }

        assertEquals(listOf("B", "b", "｡", "😀"), order)
    }

    @Test
    fun `переименование без правок пишет только путь`() {
        step(added("a"))
        step(FileChange.Renamed("a", "b", null))

        val building = builder.build().buildings.single()

        assertEquals(paths(0 to "a", 1 to "b"), building.paths)
        assertEquals(events(0 to 10), building.events)
    }

    @Test
    fun `правки и особое содержимое пишутся событиями`() {
        step(added("a"))
        step(FileChange.Modified("a", Content.Lines(10)))
        step(FileChange.Modified("a", Content.Binary))
        step(FileChange.Renamed("a", "b", Content.Uncounted))

        val building = builder.build().buildings.single()

        assertEquals(events(0 to 10, 1 to 10, 2 to Event.BINARY, 3 to Event.UNCOUNTED), building.events)
    }

    @Test
    fun `шаг без изменений не попадает в ленту`() {
        step(time = 100)
        step(added("a"), time = 200, renamesIncomplete = true)
        step(FileChange.Removed("unknown"), time = 300)

        val city = builder.build()

        assertEquals(listOf(Step(200, emptyList(), true)), city.steps)
        assertEquals(events(0 to 10), city.buildings.single().events)
    }

    @Test
    fun `подпись не убывает и не из будущего`() {
        step(added("a"), time = 100)
        step(added("b"), time = 50)
        step(added("c"), time = Instant.parse("2099-01-01T00:00:00Z").epochSecond)

        assertEquals(listOf(100L, 100L, 100L), builder.build().steps.map { it.time })
    }

    @Test
    fun `первый шаг из будущего получает время часов`() {
        step(added("a"), time = now + 1)

        assertEquals(
            now,
            builder
                .build()
                .steps
                .single()
                .time,
        )
    }

    @Test
    fun `без единого шага это отказ NoFiles`() {
        step()

        val refused = assertThrows<HistoryRefused> { builder.build() }

        assertEquals(CloneRefusal.NoFiles, refused.reason)
    }

    @Test
    fun `пути с разным регистром это разные здания`() {
        step(added("a"), added("A"))

        assertEquals(2, builder.build().buildings.size)
    }

    // Разные байтовые имена дают одну строку
    @Test
    fun `два Added одного пути в шаге дают одно здание`() {
        step(added("a", 1), added("a", 2))

        val building = builder.build().buildings.single()

        assertEquals(paths(0 to "a"), building.paths)
        assertEquals(events(0 to 1, 0 to 2), building.events)
    }

    @Test
    fun `адрес без учёта регистра это один человек, имя берётся самое позднее`() {
        stepBy(Person("Иван", "Ivan@Corp.test"))
        stepBy(Person("Иван Петров", "ivan@corp.TEST"))

        val city = builder.build()

        assertEquals(listOf("Иван Петров"), city.authors)
        assertEquals(listOf(listOf(0), listOf(0)), city.steps.map { it.authors })
    }

    @Test
    fun `длинные адреса различаются до последнего символа`() {
        val long = "a".repeat(100_000)
        stepBy(Person("один", "${long}x"), Person("два", "${long}y"))
        stepBy(Person("один", "${long.uppercase()}X"))

        val city = builder.build()

        assertEquals(listOf("один", "два"), city.authors)
        assertEquals(listOf(listOf(0, 1), listOf(0)), city.steps.map { it.authors })
    }

    @Test
    fun `одинаковые имена с разными адресами это два элемента`() {
        stepBy(Person("Иван", "one@corp.test"), Person("Иван", "two@corp.test"))

        val city = builder.build()

        assertEquals(listOf("Иван", "Иван"), city.authors)
        assertEquals(listOf(0, 1), city.steps.single().authors)
    }

    @Test
    fun `номера авторов в шаге не повторяются`() {
        stepBy(Person("a", "a@corp.test"), Person("b", "b@corp.test"), Person("a", "A@corp.test"))

        assertEquals(
            listOf(0, 1),
            builder
                .build()
                .steps
                .single()
                .authors,
        )
    }

    @Test
    fun `авторы шага без изменений не попадают в город`() {
        step(authors = listOf(Person("a", "a@corp.test")))
        stepBy(Person("b", "b@corp.test"))

        assertEquals(listOf("b"), builder.build().authors)
    }

    @Test
    fun `имя в виде адреса теряет домен`() {
        stepBy(Person("ivan@corp.test", "ivan@corp.test"))

        assertEquals(listOf("ivan"), builder.build().authors)
    }

    @Test
    fun `имя длиннее 200 символов обрезается`() {
        // Эмодзи занимает две единицы UTF-16, но это один символ
        stepBy(Person("я".repeat(199) + "😀хвост", "a@corp.test"))

        assertEquals(listOf("я".repeat(199) + "😀"), builder.build().authors)
    }

    @Test
    fun `City не содержит адресов`() {
        stepBy(
            Person("ivan@corp.test", "ivan@corp.test"),
            Person("Анна <anna@corp.test>", "anna@corp.test"),
            Person("root@localhost", "root@localhost"),
        )

        assertFalse("@" in builder.build().toString())
    }

    @Test
    fun `предел EVENTS считает события и записи путей`() {
        builder = builderWith(limits.copy(maxEvents = 4))
        step(added("a"))
        step(FileChange.Renamed("a", "b", null))
        step(FileChange.Modified("b", Content.Lines(1)))

        refused(Limit.EVENTS) { step(FileChange.Removed("b")) }
    }

    @Test
    fun `номера авторов сверх предела EVENTS это отказ, даже когда событий меньше`() {
        builder = builderWith(limits.copy(maxEvents = 4))
        val people = arrayOf(Person("a", "a@corp.test"), Person("b", "b@corp.test"), Person("c", "c@corp.test"))
        stepBy(*people)

        // Событий и записей путей после второго шага три, номеров авторов было бы шесть
        refused(Limit.EVENTS) { stepBy(*people) }
    }

    @Test
    fun `номера авторов считаются отдельно от событий и записей путей`() {
        builder = builderWith(limits.copy(maxEvents = 4))
        val people = arrayOf(Person("a", "a@corp.test"), Person("b", "b@corp.test"))
        stepBy(*people)
        stepBy(*people)

        assertEquals(2, builder.build().steps.size)
    }

    @Test
    fun `один путь хранится одним экземпляром`() {
        // Строки собираются в рантайме, как при разборе клона: литералы были бы одним объектом и так
        fun path(name: String) = StringBuilder(name).toString()
        step(added(path("a")))
        step(FileChange.Renamed(path("a"), path("b"), null))
        step(FileChange.Renamed(path("b"), path("a"), null))

        val paths =
            builder
                .build()
                .buildings
                .single()
                .paths

        assertSame(paths.first().path, paths.last().path)
    }

    @Test
    fun `дата до 1970 года становится нулём`() {
        step(added("a"), time = -100)
        step(added("b"), time = -50)

        assertEquals(listOf(0L, 0L), builder.build().steps.map { it.time })
    }

    @Test
    fun `предел PATHS считает уникальные пути`() {
        builder = builderWith(limits.copy(maxPaths = 2))
        step(added("a"))
        step(FileChange.Renamed("a", "b", null))
        step(FileChange.Renamed("b", "a", null))

        refused(Limit.PATHS) { step(added("c")) }
    }

    @Test
    fun `предел PATHS_LENGTH считает байты уникальных путей`() {
        builder = builderWith(limits.copy(maxPathBytes = 3))
        step(added("ф"))
        step(FileChange.Removed("ф"))
        step(added("ф"))
        step(added("a"))

        refused(Limit.PATHS_LENGTH) { step(added("b")) }
    }

    @Test
    fun `предел PATH_LENGTH считает байты одного пути`() {
        builder = builderWith(limits.copy(maxPathLength = 2))
        step(added("ф"))

        refused(Limit.PATH_LENGTH) { step(FileChange.Renamed("ф", "фa", null)) }
    }

    @Test
    fun `предел AUTHORS считает людей`() {
        builder = builderWith(limits.copy(maxAuthors = 1))
        stepBy(Person("a", "a@corp.test"))
        stepBy(Person("A", "A@corp.test"))

        refused(Limit.AUTHORS) { stepBy(Person("b", "b@corp.test")) }
    }
}
