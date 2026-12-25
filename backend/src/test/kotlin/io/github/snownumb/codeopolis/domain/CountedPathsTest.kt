package io.github.snownumb.codeopolis.domain

import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

class CountedPathsTest {
    @Test
    fun `чужой и сгенерированный код в город не попадает`() {
        listOf(
            "packages/a/dist/x.js",
            "node_modules/x",
            "vendor/x.go",
            "third_party/x.c",
            "a/yarn.lock",
            "package-lock.json",
            "go.sum",
            "app.min.js",
            "a/style.min.css",
            "app.js.map",
        ).forEach { assertFalse(CountedPaths.isCounted(it), it) }
    }

    // Папки и имена совпадают точно: похожее имя это обычный файл
    @Test
    fun `похожие имена считаются`() {
        listOf(
            "Dist/x",
            "vendors/x",
            "src/lock.kt",
            "dist",
            "src/vendor",
            "my-yarn.lock",
            "app.min.json",
        ).forEach { assertTrue(CountedPaths.isCounted(it), it) }
    }
}
