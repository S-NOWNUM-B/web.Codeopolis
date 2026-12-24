package io.github.snownumb.codeopolis.domain

// Чужой и сгенерированный код заслонил бы в городе работу самих авторов
object CountedPaths {
    private val folders = setOf("node_modules", "vendor", "third_party", "dist")

    private val lockFiles =
        setOf(
            "package-lock.json",
            "npm-shrinkwrap.json",
            "pnpm-lock.yaml",
            "yarn.lock",
            "bun.lock",
            "bun.lockb",
            "Cargo.lock",
            "poetry.lock",
            "uv.lock",
            "composer.lock",
            "Gemfile.lock",
            "go.sum",
        )

    private val suffixes = listOf(".min.js", ".min.css", ".map")

    fun isCounted(path: String): Boolean {
        val segments = path.split('/')
        val name = segments.last()
        return segments.dropLast(1).none { it in folders } &&
            name !in lockFiles &&
            suffixes.none { name.endsWith(it) }
    }
}
