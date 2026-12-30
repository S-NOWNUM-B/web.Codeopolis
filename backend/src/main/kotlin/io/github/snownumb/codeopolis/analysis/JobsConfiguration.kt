package io.github.snownumb.codeopolis.analysis

import io.github.snownumb.codeopolis.domain.CityStore
import org.springframework.boot.context.properties.ConfigurationProperties
import org.springframework.boot.context.properties.EnableConfigurationProperties
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import java.time.Duration

@ConfigurationProperties("codeopolis.jobs")
data class JobsProperties(
    val checking: Int,
    val analyzing: Int,
    val headTimeout: Duration,
    val retention: Duration,
    val maxFinished: Int,
    val perClient: Int,
    val checkingPerClient: Int,
)

@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(JobsProperties::class)
class JobsConfiguration {
    @Bean
    fun analysisJobs(
        properties: JobsProperties,
        cloner: RepositoryCloner,
        analyzer: RepositoryAnalyzer,
        store: CityStore,
    ) = with(properties) {
        AnalysisJobRunner(
            JobSettings(checking, analyzing, retention, maxFinished, perClient, checkingPerClient),
            { cloner.head(it, headTimeout) },
            { link, progress -> cloner.clone(link.url, progress) },
            analyzer::analyze,
            store,
        )
    }
}
