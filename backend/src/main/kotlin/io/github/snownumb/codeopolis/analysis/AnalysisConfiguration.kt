package io.github.snownumb.codeopolis.analysis

import io.github.snownumb.codeopolis.domain.HistoryLimits
import org.springframework.boot.context.properties.ConfigurationProperties
import org.springframework.boot.context.properties.EnableConfigurationProperties
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.util.unit.DataSize
import java.time.Clock
import java.time.Duration

@ConfigurationProperties("codeopolis.analysis")
data class AnalysisProperties(
    val maxEvents: Int,
    val maxPaths: Int,
    val maxPathBytes: DataSize,
    val maxPathLength: DataSize,
    val maxAuthors: Int,
    val maxNameLength: Int,
    val maxCountedSize: DataSize,
    val maxTreeBytes: DataSize,
    val maxSimilaritySize: DataSize,
    val renameLimit: Int,
    val maxStepEntries: Int,
    val timeout: Duration,
)

@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(AnalysisProperties::class)
class AnalysisConfiguration {
    @Bean
    fun historyLimits(properties: AnalysisProperties) =
        with(properties) {
            HistoryLimits(maxEvents, maxPaths, maxPathBytes.toBytes(), bytes(maxPathLength), maxAuthors, maxNameLength)
        }

    @Bean
    fun sourceSettings(properties: AnalysisProperties) =
        with(properties) {
            SourceSettings(
                maxCountedBytes = maxCountedSize.toBytes(),
                renameLimit = renameLimit,
                maxSimilarityBytes = bytes(maxSimilaritySize),
                maxStepEntries = maxStepEntries,
                maxPathLength = bytes(maxPathLength),
                maxPathBytes = maxPathBytes.toBytes(),
                maxTreeBytes = maxTreeBytes.toBytes(),
                maxAuthors = maxAuthors,
            )
        }

    @Bean
    fun repositoryAnalyzer(
        properties: AnalysisProperties,
        settings: SourceSettings,
        limits: HistoryLimits,
    ): RepositoryAnalyzer {
        val clock = Clock.systemUTC()
        return RepositoryAnalyzer(
            { repository, deadline -> GitFileSource(repository, settings, deadline, clock) },
            limits,
            properties.timeout,
            clock,
        )
    }

    // Переполнение должно ронять запуск, а не молча менять предел
    private fun bytes(size: DataSize) = Math.toIntExact(size.toBytes())
}
