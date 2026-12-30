package io.github.snownumb.codeopolis.domain

import java.time.Instant

class StoredCity(
    val name: String,
    val branch: String,
    val headSha: String,
    val analyzedAt: Instant,
    // Город в том виде, в каком уходит клиенту: JSON, сжатый gzip
    val payload: ByteArray,
)

// Один город на репозиторий. Любое чтение считается открытием и отодвигает вытеснение
interface CityStore {
    // null значит записано. При отказе прежний город остаётся целым
    fun save(
        link: RepositoryLink,
        branch: String,
        headSha: String,
        city: City,
    ): CloneRefusal.TooLarge?

    // Годен без разбора: совпали голова ветки, правила разбора и формат
    fun findCurrent(
        link: RepositoryLink,
        headSha: String,
    ): StoredCity?

    // Для случая, когда GitHub не отвечает: достаточно, чтобы клиент мог прочитать формат
    fun findReadable(link: RepositoryLink): StoredCity?

    fun delete(link: RepositoryLink)
}
