package io.github.snownumb.codeopolis.domain

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.assertThrows
import java.time.Clock
import java.time.Instant
import java.time.ZoneOffset

class HistoryBuilderTest {
    private val now = 1_000_000L
    private val builder =
        HistoryBuilder(
            HistoryLimits(
                maxEvents = 1_000_000,
                maxPaths = 50_000,
                maxPathBytes = 8L * 1024 * 1024,
                maxPathLength = 4096,
                maxAuthors = 10_000,
                maxNameLength = 200,
            ),
            Clock.fixed(Instant.ofEpochSecond(now), ZoneOffset.UTC),
        )

    private fun step(
        vararg changes: FileChange,
        time: Long = 100,
        renamesIncomplete: Boolean = false,
    ) = builder.add(SourceStep(time, emptyList(), changes.toList(), renamesIncomplete))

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
}
