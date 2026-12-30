package io.github.snownumb.codeopolis.storage

import io.github.snownumb.codeopolis.TestcontainersConfiguration
import io.github.snownumb.codeopolis.domain.Building
import io.github.snownumb.codeopolis.domain.City
import io.github.snownumb.codeopolis.domain.CityStore
import io.github.snownumb.codeopolis.domain.CloneRefusal
import io.github.snownumb.codeopolis.domain.Event
import io.github.snownumb.codeopolis.domain.Limit
import io.github.snownumb.codeopolis.domain.PathAt
import io.github.snownumb.codeopolis.domain.RepositoryLink
import io.github.snownumb.codeopolis.domain.Step
import org.bson.Document
import org.junit.jupiter.api.Assertions.assertArrayEquals
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertNotNull
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertThrows
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.context.annotation.Import
import org.springframework.dao.DataAccessException
import org.springframework.dao.DataAccessResourceFailureException
import org.springframework.data.mongodb.core.MongoOperations
import org.springframework.data.mongodb.core.MongoTemplate
import org.springframework.data.mongodb.core.aggregation.AggregationResults
import org.springframework.data.mongodb.core.aggregation.TypedAggregation
import org.springframework.data.mongodb.core.query.Query
import org.springframework.data.mongodb.core.query.Update
import org.springframework.util.unit.DataSize
import java.time.Clock
import java.time.Instant
import java.time.ZoneId
import java.time.ZoneOffset
import java.util.concurrent.TimeUnit

@SpringBootTest
@Import(TestcontainersConfiguration::class)
class MongoCityStoreTest(
    @param:Autowired private val mongo: MongoTemplate,
    @param:Autowired private val configured: CityStore,
) {
    private class MovingClock : Clock() {
        var now: Instant = Instant.parse("2026-12-30T10:00:00Z")

        fun tick() {
            now = now.plusSeconds(60)
        }

        override fun instant() = now

        override fun getZone(): ZoneId = ZoneOffset.UTC

        override fun withZone(zone: ZoneId) = this
    }

    private val clock = MovingClock()
    private val link = RepositoryLink("Owner", "Repo")
    private val city =
        City(
            authors = listOf("Анна"),
            steps = listOf(Step(1_700_000_000, listOf(0), false)),
            buildings = listOf(Building(listOf(PathAt(0, "a.kt")), listOf(Event(0, 10)))),
        )

    @BeforeEach
    fun clean() {
        mongo.remove(Query(), COLLECTION)
    }

    private fun store(
        maxCityBytes: Long = 1_000_000,
        maxCities: Int = 100,
    ) = MongoCityStore(mongo, maxCityBytes, maxCities, clock)

    private fun documents() = mongo.findAll(Document::class.java, COLLECTION)

    private fun change(
        field: String,
        value: Any,
    ) {
        mongo.updateMulti(Query(), Update().set(field, value), COLLECTION)
    }

    @Test
    fun `записанный город читается теми же байтами`() {
        assertNull(store().save(link, "main", "aaa", city))

        assertEquals(clock.now, store().findCurrent(link, "aaa")!!.analyzedAt)
        val found = store().findReadable(link)!!

        assertEquals("Owner/Repo", found.name)
        assertEquals("main", found.branch)
        assertEquals("aaa", found.headSha)
        assertEquals(clock.now, found.analyzedAt)
        assertArrayEquals(CityPayload.write(city), found.payload)
        assertEquals("owner/repo", documents().single().getString("_id"))
    }

    @Test
    fun `повторная запись заменяет город того же репозитория в любом регистре`() {
        store().save(link, "main", "aaa", city)
        clock.tick()

        store().save(RepositoryLink("owner", "REPO"), "dev", "bbb", city)

        assertEquals(1, documents().size)
        assertNotNull(store().findCurrent(link, "bbb"))
        val found = store().findReadable(link)!!
        assertEquals("owner/REPO", found.name)
        assertEquals("dev", found.branch)
        assertEquals(clock.now, found.analyzedAt)
    }

    @Test
    fun `без разбора не годится город другой головы или других правил`() {
        store().save(link, "main", "aaa", city)

        assertNull(store().findCurrent(link, "bbb"))
        change("parserVersion", 0)
        assertNull(store().findCurrent(link, "aaa"))
        assertNotNull(store().findReadable(link))
    }

    @Test
    fun `город другого формата не отдаётся никак`() {
        store().save(link, "main", "aaa", city)

        change("formatVersion", 0)

        assertNull(store().findCurrent(link, "aaa"))
        assertNull(store().findReadable(link))
    }

    @Test
    fun `слишком большой город не записывается и не трогает прежний`() {
        store().save(link, "main", "aaa", city)

        val refusal = store(maxCityBytes = 10).save(link, "main", "bbb", city)

        assertEquals(CloneRefusal.TooLarge(Limit.CITY_SIZE), refusal)
        assertEquals("aaa", store().findReadable(link)!!.headSha)
    }

    @Test
    fun `город ровно в предел записывается`() {
        val size = CityPayload.write(city).size.toLong()

        assertNull(store(maxCityBytes = size).save(link, "main", "aaa", city))
    }

    @Test
    fun `сверх предела удаляется город, который открывали давнее всех`() {
        val store = store(maxCities = 2)
        val first = RepositoryLink("o", "first")
        val second = RepositoryLink("o", "second")
        val third = RepositoryLink("o", "third")
        store.save(first, "main", "a", city)
        clock.tick()
        store.save(second, "main", "b", city)
        clock.tick()
        store.findCurrent(first, "a")
        clock.tick()

        store.save(third, "main", "c", city)

        assertEquals(setOf("o/first", "o/third"), documents().map { it.getString("_id") }.toSet())
    }

    @Test
    fun `отметка города читается без него и считается открытием`() {
        val store = store(maxCities = 2)
        val first = RepositoryLink("o", "first")
        store.save(first, "main", "a", city)
        val saved = clock.now
        clock.tick()
        store.save(RepositoryLink("o", "second"), "main", "b", city)
        clock.tick()

        val stamp = store.findStamp(first)!!
        clock.tick()
        store.save(RepositoryLink("o", "third"), "main", "c", city)

        assertEquals("a", stamp.headSha)
        assertEquals(saved, stamp.analyzedAt)
        // Частичная выборка не должна переписать документ
        assertArrayEquals(CityPayload.write(city), store.findReadable(first)!!.payload)
    }

    @Test
    fun `чтение без сверки тоже считается открытием`() {
        val store = store(maxCities = 2)
        val first = RepositoryLink("o", "first")
        store.save(first, "main", "a", city)
        clock.tick()
        store.save(RepositoryLink("o", "second"), "main", "b", city)
        clock.tick()
        store.findReadable(first)
        clock.tick()

        store.save(RepositoryLink("o", "third"), "main", "c", city)

        assertNotNull(store.findReadable(first))
    }

    @Test
    fun `город, открытый во время вытеснения, остаётся`() {
        val first = RepositoryLink("o", "first")
        store().save(first, "main", "a", city)
        clock.tick()
        // Открытие встаёт ровно между выборкой лишних и их удалением
        val interrupted =
            object : MongoOperations by mongo {
                override fun <O : Any> aggregate(
                    aggregation: TypedAggregation<*>,
                    outputType: Class<O>,
                ): AggregationResults<O> =
                    mongo.aggregate(aggregation, outputType).also {
                        clock.tick()
                        store().findReadable(first)
                    }
            }

        MongoCityStore(interrupted, 1_000_000, 1, clock).save(RepositoryLink("o", "second"), "main", "b", city)

        assertNotNull(store().findReadable(first))
    }

    @Test
    fun `сбой записи не трогает прежний город`() {
        store().save(link, "main", "aaa", city)
        // Отказ приходит от самой базы, как при обрыве на записи
        val rejected = Document("headSha", Document("\$ne", "bbb"))
        mongo.executeCommand(Document("collMod", COLLECTION).append("validator", rejected))
        try {
            assertThrows(DataAccessException::class.java) { store().save(link, "main", "bbb", city) }
        } finally {
            mongo.executeCommand(Document("collMod", COLLECTION).append("validator", Document()))
        }

        assertEquals("aaa", store().findReadable(link)!!.headSha)
    }

    @Test
    fun `сбой вытеснения не отменяет записанный город`() {
        val broken =
            object : MongoOperations by mongo {
                override fun <O : Any> aggregate(
                    aggregation: TypedAggregation<*>,
                    outputType: Class<O>,
                ): AggregationResults<O> = throw DataAccessResourceFailureException("обрыв")
            }

        assertNull(MongoCityStore(broken, 1_000_000, 1, clock).save(link, "main", "aaa", city))

        assertEquals("aaa", store().findReadable(link)!!.headSha)
    }

    @Test
    fun `у запросов к базе есть срок`() {
        assertEquals(10_000, mongo.db.getTimeout(TimeUnit.MILLISECONDS))
    }

    @Test
    fun `удалённый город больше не отдаётся`() {
        store().save(link, "main", "aaa", city)

        store().delete(RepositoryLink("OWNER", "repo"))

        assertNull(store().findReadable(link))
    }

    @Test
    fun `пределы хранения равны согласованным`(
        @Autowired properties: StorageProperties,
    ) {
        assertEquals(StorageProperties(DataSize.ofMegabytes(15), 100), properties)
    }

    @Test
    fun `приложение собирает хранилище из настроек`() {
        assertNull(configured.save(link, "main", "aaa", city))
        assertNotNull(configured.findCurrent(link, "aaa"))
    }

    private companion object {
        const val COLLECTION = "cities"
    }
}
