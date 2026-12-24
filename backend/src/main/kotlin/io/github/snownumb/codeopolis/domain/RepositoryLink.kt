package io.github.snownumb.codeopolis.domain

import java.net.URI
import java.net.URISyntaxException

// Публичный репозиторий GitHub: других источников по ссылке нет
data class RepositoryLink(
    val owner: String,
    val name: String,
) {
    val url: String get() = "https://github.com/$owner/$name.git"

    companion object {
        private const val HOST = "github.com"
        private const val MAX_NAME = 100
        private val PATH = Regex("^/([A-Za-z0-9-]{1,39})/([A-Za-z0-9._-]+)/?$")

        fun parse(input: String): RepositoryLink? {
            val uri =
                try {
                    URI(input.trim())
                } catch (_: URISyntaxException) {
                    return null
                }
            // Сравнивается authority целиком: логин и порт в нём делают ссылку чужой
            if (uri.scheme != "https" || !HOST.equals(uri.rawAuthority, ignoreCase = true)) return null
            if (uri.rawQuery != null || uri.rawFragment != null) return null

            val (owner, rawName) = PATH.matchEntire(uri.rawPath)?.destructured ?: return null
            val name = rawName.removeSuffix(".git")
            if (name.isEmpty() || name.length > MAX_NAME || name == "." || name == "..") return null
            return RepositoryLink(owner, name)
        }
    }
}
