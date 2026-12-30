package io.github.snownumb.codeopolis.storage

import io.github.snownumb.codeopolis.domain.City
import io.github.snownumb.codeopolis.domain.CityStamp
import io.github.snownumb.codeopolis.domain.CityStore
import io.github.snownumb.codeopolis.domain.CloneRefusal
import io.github.snownumb.codeopolis.domain.Limit
import io.github.snownumb.codeopolis.domain.PARSER_VERSION
import io.github.snownumb.codeopolis.domain.RepositoryLink
import io.github.snownumb.codeopolis.domain.StoredCity
import org.bson.Document
import org.slf4j.LoggerFactory
import org.springframework.dao.DataAccessException
import org.springframework.data.annotation.Id
import org.springframework.data.domain.Sort
import org.springframework.data.mongodb.core.MongoOperations
import org.springframework.data.mongodb.core.ReplaceOptions
import org.springframework.data.mongodb.core.aggregation.Aggregation
import org.springframework.data.mongodb.core.findAndModify
import org.springframework.data.mongodb.core.query.Criteria
import org.springframework.data.mongodb.core.query.Query
import org.springframework.data.mongodb.core.query.Update
import org.springframework.data.mongodb.core.query.isEqualTo
import org.springframework.data.mongodb.core.remove
import java.time.Clock
import java.time.Instant
import java.time.temporal.ChronoUnit
import org.springframework.data.mongodb.core.mapping.Document as Collection

@Collection("cities")
internal class CityDocument(
    @field:Id val id: String,
    val name: String,
    val branch: String,
    val headSha: String,
    val parserVersion: Int,
    val formatVersion: Int,
    val analyzedAt: Instant,
    val openedAt: Instant,
    val payload: ByteArray,
)

// Тот же документ без города
@Collection("cities")
internal class CityStampDocument(
    @field:Id val id: String,
    val headSha: String,
    val analyzedAt: Instant,
)

class MongoCityStore(
    private val mongo: MongoOperations,
    private val maxCityBytes: Long,
    private val maxCities: Int,
    private val clock: Clock,
) : CityStore {
    private val logger = LoggerFactory.getLogger(javaClass)

    init {
        // С нулём хранилище удаляло бы только что записанный город
        require(maxCities > 0) { "codeopolis.storage.max-cities должен быть больше нуля" }
    }

    override fun save(
        link: RepositoryLink,
        branch: String,
        headSha: String,
        city: City,
    ): CloneRefusal.TooLarge? {
        val payload = CityPayload.write(city)
        if (payload.size > maxCityBytes) return CloneRefusal.TooLarge(Limit.CITY_SIZE)
        val now = now()
        val document =
            CityDocument(
                id = key(link),
                name = "${link.owner}/${link.name}",
                branch = branch,
                headSha = headSha,
                parserVersion = PARSER_VERSION,
                formatVersion = CityPayload.VERSION,
                analyzedAt = now,
                openedAt = now,
                payload = payload,
            )
        // Одна замена документа атомарна: прерванная запись оставляет прежний город
        mongo.replace(Query(byKey(link)), document, ReplaceOptions.replaceOptions().upsert())
        try {
            evict()
        } catch (failure: DataAccessException) {
            // Город уже записан: лишний старый уберётся при следующей записи
            logger.warn("Вытеснение старых городов не удалось: {}", failure.javaClass.name)
        }
        return null
    }

    override fun findCurrent(
        link: RepositoryLink,
        headSha: String,
    ): CityStamp? =
        openStamp(
            byKey(link)
                .and("formatVersion")
                .isEqualTo(CityPayload.VERSION)
                .and("parserVersion")
                .isEqualTo(PARSER_VERSION)
                .and("headSha")
                .isEqualTo(headSha),
        )

    override fun findReadable(link: RepositoryLink): StoredCity? = open(readable(link))

    override fun findStamp(link: RepositoryLink): CityStamp? = openStamp(readable(link))

    override fun delete(link: RepositoryLink) {
        mongo.remove<CityDocument>(Query(byKey(link)))
    }

    // Чтение и отметка открытия одним запросом: вытеснение не вклинится между ними
    private fun open(criteria: Criteria): StoredCity? =
        mongo
            .findAndModify<CityDocument>(Query(criteria), Update().set("openedAt", now()))
            ?.let { StoredCity(it.name, it.branch, it.headSha, it.analyzedAt, it.payload) }

    private fun openStamp(criteria: Criteria): CityStamp? {
        val query = Query(criteria)
        query.fields().include("headSha", "analyzedAt")
        return mongo
            .findAndModify<CityStampDocument>(query, Update().set("openedAt", now()))
            ?.let { CityStamp(it.headSha, it.analyzedAt) }
    }

    private fun readable(link: RepositoryLink) = byKey(link).and("formatVersion").isEqualTo(CityPayload.VERSION)

    // Выборка только ключей и дат: иначе сортировка тащила бы через память базы все города целиком
    private fun evict() {
        val excess =
            Aggregation.newAggregation(
                CityDocument::class.java,
                Aggregation.project("openedAt"),
                Aggregation.sort(Sort.by(Sort.Order.desc("openedAt"), Sort.Order.asc("_id"))),
                Aggregation.skip(maxCities.toLong()),
            )
        val found = mongo.aggregate(excess, Document::class.java).mappedResults
        if (found.isEmpty()) return
        // Открытый или перезаписанный после выборки город получил отметку позже и остаётся
        val expired =
            Criteria
                .where("id")
                .`in`(found.map { it.getString("_id") })
                .and("openedAt")
                .lte(found.first().getDate("openedAt").toInstant())
        mongo.remove<CityDocument>(Query(expired))
    }

    private fun key(link: RepositoryLink) = "${link.owner}/${link.name}".lowercase()

    private fun byKey(link: RepositoryLink) = Criteria.where("id").isEqualTo(key(link))

    // База хранит миллисекунды: лишняя точность разошлась бы с прочитанным
    private fun now() = clock.instant().truncatedTo(ChronoUnit.MILLIS)
}
