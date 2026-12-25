package io.github.snownumb.codeopolis.analysis

import io.github.snownumb.codeopolis.domain.Building
import io.github.snownumb.codeopolis.domain.City
import io.github.snownumb.codeopolis.domain.Event
import io.github.snownumb.codeopolis.domain.PathAt
import io.github.snownumb.codeopolis.domain.Step
import org.eclipse.jgit.api.Git
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.condition.EnabledIfSystemProperty
import org.junit.jupiter.api.io.TempDir
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer
import org.springframework.boot.test.context.runner.ApplicationContextRunner
import java.io.ByteArrayOutputStream
import java.lang.management.ManagementFactory
import java.lang.management.MemoryType
import java.nio.file.Path
import java.util.zip.GZIPOutputStream
import kotlin.time.measureTime
import kotlin.time.measureTimedValue

class AnalysisMeasurementTest {
    @Test
    fun `город пишется массивами, как в документе хранения`() {
        val city =
            City(
                authors = listOf("Анна"),
                steps = listOf(Step(1_700_000_000, listOf(0), false)),
                buildings = listOf(Building(listOf(PathAt(0, "a.kt")), listOf(Event(0, 10)))),
            )

        assertEquals(
            """{"authors":["Анна"],"steps":[[1700000000,[0],false]],"buildings":[{"paths":[[0,"a.kt"]],"events":[[0,10]]}]}""",
            CityJson.write(city).decodeToString(),
        )
    }

    @TempDir
    lateinit var root: Path

    @Test
    @EnabledIfSystemProperty(named = "codeopolis.measure", matches = "true")
    fun `замер разбора по плану`() = measure("план", HistoryShape(10_000, changes = 20, renames = 0, realContent = false))

    @Test
    @EnabledIfSystemProperty(named = "codeopolis.measure", matches = "true")
    fun `замер разбора с поиском по сходству`() {
        measure("сходство", HistoryShape(10_000, changes = 20, renames = 2, realContent = true))
    }

    // 98 изменений на коммит: больше предел в миллион событий уже не пропустит
    @Test
    @EnabledIfSystemProperty(named = "codeopolis.measure", matches = "true")
    fun `замер разбора у предела событий`() = measure("предел", HistoryShape(10_000, changes = 98, renames = 0, realContent = false))

    private fun measure(
        name: String,
        shape: HistoryShape,
    ) {
        val directory = root.resolve("repository")
        val written = measureTime { SyntheticHistory(shape).write(directory) }
        // Клон с GitHub приходит с дельтами, а без них разбор читал бы объекты дешевле настоящего
        val packed = measureTime { repack(directory) }
        val packSize =
            directory
                .resolve("objects")
                .toFile()
                .walk()
                .filter { it.isFile }
                .sumOf { it.length() }
        report(name, "генерация: запись $written, repack $packed, объекты ${mb(packSize)}")

        ApplicationContextRunner()
            .withInitializer(ConfigDataApplicationContextInitializer())
            .withUserConfiguration(AnalysisConfiguration::class.java)
            .run { context -> analyze(name, directory, context.getBean(RepositoryAnalyzer::class.java)) }
    }

    private fun analyze(
        name: String,
        directory: Path,
        analyzer: RepositoryAnalyzer,
    ) {
        val pools = ManagementFactory.getMemoryPoolMXBeans().filter { it.type == MemoryType.HEAP }
        System.gc()
        val before = ManagementFactory.getMemoryMXBean().heapMemoryUsage.used
        pools.forEach { it.resetPeakUsage() }

        val (outcome, time) =
            Git.open(directory.toFile()).use { git ->
                measureTimedValue { analyzer.analyze(git.repository) { _, _ -> } }
            }

        // Пики пулов случаются не одновременно, поэтому сумма это верхняя оценка вместе с мусором
        val peak = pools.sumOf { it.peakUsage.used }
        report(name, "разбор: $time, исход ${outcome.javaClass.simpleName}")
        report(name, "куча: до ${mb(before)}, пик ${mb(peak)}, -Xmx ${mb(Runtime.getRuntime().maxMemory())}")
        if (outcome is AnalysisOutcome.Refused) report(name, "отказ: ${outcome.reason}")
        val city = (outcome as AnalysisOutcome.Analyzed).city

        System.gc()
        val kept = ManagementFactory.getMemoryMXBean().heapMemoryUsage.used
        val (json, serialized) = measureTimedValue { CityJson.write(city) }
        val compressed = ByteArrayOutputStream()
        GZIPOutputStream(compressed).use { it.write(json) }

        val events = city.buildings.sumOf { it.events.size }
        val paths = city.buildings.sumOf { it.paths.size }
        val incomplete = city.steps.count { it.renamesIncomplete }
        report(name, "город: шагов ${city.steps.size}, зданий ${city.buildings.size}, событий $events, записей путей $paths")
        report(name, "неполных переименований $incomplete, куча с готовым городом после сборки ${mb(kept)}")
        report(name, "JSON ${mb(json.size.toLong())} за $serialized, gzip ${mb(compressed.size().toLong())}")

        // Новое здание вместо переезда значило бы, что переименования не нашлись и замер мерил не то
        assertEquals(SyntheticHistory.FILES, city.buildings.size)
    }

    private fun repack(directory: Path) {
        val process =
            ProcessBuilder("git", "-C", directory.toString(), "repack", "-a", "-d", "-f", "-q")
                .apply {
                    environment()["GIT_CONFIG_GLOBAL"] = "/dev/null"
                    environment()["GIT_CONFIG_NOSYSTEM"] = "1"
                }.inheritIO()
                .start()
        assertEquals(0, process.waitFor())
    }

    private fun report(
        name: String,
        line: String,
    ) = println("ЗАМЕР [$name] $line")

    private fun mb(bytes: Long) = "%.1f МБ".format(bytes / 1024.0 / 1024.0)
}
