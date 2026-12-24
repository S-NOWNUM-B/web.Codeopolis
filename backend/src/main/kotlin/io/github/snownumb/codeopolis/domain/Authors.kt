package io.github.snownumb.codeopolis.domain

import java.nio.ByteBuffer
import java.security.MessageDigest

// Склеивает людей по адресу. Наружу уходят только номера и имена
internal class Authors(
    private val maxAuthors: Int,
    private val maxNameLength: Int,
) {
    private val numbers = HashMap<ByteBuffer, Int>()
    private val digest = MessageDigest.getInstance("SHA-256")
    private val names = mutableListOf<String>()

    // Шаги приходят по порядку, поэтому последнее записанное имя и есть самое позднее
    fun register(people: List<Person>): List<Int> =
        people
            .map { person ->
                val number = numberOf(keyOf(person.email))
                names[number] = shown(person.name)
                number
            }.distinct()

    fun names(): List<String> = names.toList()

    // Адрес из чужого репозитория не ограничен по длине: в памяти остаётся только его хеш
    private fun keyOf(email: String) = ByteBuffer.wrap(digest.digest(email.lowercase().encodeToByteArray()))

    private fun numberOf(key: ByteBuffer) =
        numbers.getOrPut(key) {
            if (names.size >= maxAuthors) throw HistoryRefused(CloneRefusal.TooLarge(Limit.AUTHORS))
            names += ""
            names.lastIndex
        }

    // Адрес бывает и внутри имени («Имя <адрес>»), а в город он попасть не должен
    private fun shown(name: String): String {
        val safe = name.replace(DOMAIN, "")
        if (safe.codePointCount(0, safe.length) <= maxNameLength) return safe
        // Счёт по символам, чтобы не разрезать суррогатную пару
        return safe.substring(0, safe.offsetByCodePoints(0, maxNameLength))
    }

    private companion object {
        // Домен отбрасывается только вплотную к имени ящика: одиночные «@ник» и « @ » это не адрес
        val DOMAIN = Regex("""(?<=[^\s<(])@[^\s@<>()]+""")
    }
}
