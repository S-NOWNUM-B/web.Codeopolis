package io.github.snownumb.codeopolis.analysis

import io.github.snownumb.codeopolis.domain.CloneLimits
import io.github.snownumb.codeopolis.domain.RepositoryInspector
import org.springframework.boot.context.properties.ConfigurationProperties
import org.springframework.boot.context.properties.EnableConfigurationProperties
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.util.unit.DataSize
import tools.jackson.databind.json.JsonMapper
import java.net.URI
import java.net.http.HttpClient
import java.nio.file.Path
import java.time.Clock
import java.time.Duration

@ConfigurationProperties("codeopolis.clone")
data class CloneProperties(
    val maxSize: DataSize,
    val maxCommits: Int,
    val maxFiles: Int,
    val maxDepth: Int,
    val timeout: Duration,
    val workDir: Path,
    val githubApi: URI,
    val concurrent: Int,
)

@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(CloneProperties::class)
class CloneConfiguration {
    @Bean
    fun cloneLimits(properties: CloneProperties) =
        with(properties) { CloneLimits(maxSize.toBytes(), maxCommits, maxFiles, maxDepth, timeout) }

    @Bean
    fun repositoryCloner(
        properties: CloneProperties,
        limits: CloneLimits,
        mapper: JsonMapper,
    ): RepositoryCloner {
        val client = HttpClient.newBuilder().followRedirects(HttpClient.Redirect.NEVER).build()
        val probe = GitHubSizeProbe(properties.githubApi, client, mapper)
        val cloner = RepositoryCloner(limits, probe, properties.workDir, Clock.systemUTC()) { it.url }
        cloner.dropLeftovers()
        return cloner
    }

    @Bean
    fun repositoryInspector(
        properties: CloneProperties,
        cloner: RepositoryCloner,
    ): RepositoryInspector = CloningInspector(properties.concurrent, cloner::clone)
}
