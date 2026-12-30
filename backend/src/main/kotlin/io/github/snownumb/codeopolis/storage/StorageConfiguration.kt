package io.github.snownumb.codeopolis.storage

import io.github.snownumb.codeopolis.domain.CityStore
import org.springframework.boot.context.properties.ConfigurationProperties
import org.springframework.boot.context.properties.EnableConfigurationProperties
import org.springframework.boot.mongodb.autoconfigure.MongoClientSettingsBuilderCustomizer
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.data.mongodb.core.MongoOperations
import org.springframework.util.unit.DataSize
import java.time.Clock
import java.time.Duration
import java.util.concurrent.TimeUnit

@ConfigurationProperties("codeopolis.storage")
data class StorageProperties(
    val maxCitySize: DataSize,
    val maxCities: Int,
)

@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(StorageProperties::class)
class StorageConfiguration {
    // Без срока зависший запрос держал бы место разбора: отмена корутины блокирующий вызов не прерывает
    @Bean
    fun queryTimeout() = MongoClientSettingsBuilderCustomizer { it.timeout(QUERY_TIMEOUT.toMillis(), TimeUnit.MILLISECONDS) }

    @Bean
    fun cityStore(
        mongo: MongoOperations,
        properties: StorageProperties,
    ): CityStore = MongoCityStore(mongo, properties.maxCitySize.toBytes(), properties.maxCities, Clock.systemUTC())

    private companion object {
        val QUERY_TIMEOUT: Duration = Duration.ofSeconds(10)
    }
}
