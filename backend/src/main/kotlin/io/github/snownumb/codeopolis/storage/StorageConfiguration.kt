package io.github.snownumb.codeopolis.storage

import io.github.snownumb.codeopolis.domain.CityStore
import org.springframework.boot.context.properties.ConfigurationProperties
import org.springframework.boot.context.properties.EnableConfigurationProperties
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.data.mongodb.core.MongoOperations
import org.springframework.util.unit.DataSize
import java.time.Clock

@ConfigurationProperties("codeopolis.storage")
data class StorageProperties(
    val maxCitySize: DataSize,
    val maxCities: Int,
)

@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(StorageProperties::class)
class StorageConfiguration {
    @Bean
    fun cityStore(
        mongo: MongoOperations,
        properties: StorageProperties,
    ): CityStore = MongoCityStore(mongo, properties.maxCitySize.toBytes(), properties.maxCities, Clock.systemUTC())
}
