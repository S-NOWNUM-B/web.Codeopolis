package io.github.snownumb.codeopolis.domain

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Test

class RepositoryLinkTest {
    @Test
    fun `принимает ссылку на репозиторий github в обычных написаниях`() {
        val expected = RepositoryLink("octo-cat", "hello.world_1")
        listOf(
            "https://github.com/octo-cat/hello.world_1",
            "https://github.com/octo-cat/hello.world_1.git",
            "https://github.com/octo-cat/hello.world_1/",
            "  https://GitHub.com/octo-cat/hello.world_1  ",
        ).forEach { assertEquals(expected, RepositoryLink.parse(it), it) }
        assertEquals("https://github.com/octo-cat/hello.world_1.git", expected.url)
    }

    @Test
    fun `считает длину имени без окончания git`() {
        val name = "b".repeat(100)
        assertEquals(RepositoryLink("a", name), RepositoryLink.parse("https://github.com/a/$name.git"))
    }

    @Test
    fun `отклоняет всё, что не является ссылкой на репозиторий github`() {
        listOf(
            "",
            "http://github.com/a/b",
            "git@github.com:a/b",
            "ssh://github.com/a/b",
            "file:///etc/passwd",
            "https://gitlab.com/a/b",
            "https://github.com.evil.io/a/b",
            "https://user@github.com/a/b",
            "https://github.com@evil.io/a/b",
            "https://github.com:443/a/b",
            "https://github.com/a/b?x=1",
            "https://github.com/a/b#x",
            "https://github.com/a",
            "https://github.com/a/b/c",
            "https://github.com//b",
            "https://github.com/a/..",
            "https://github.com/a/.",
            "https://github.com/a/.git",
            "https://github.com/a/%2e%2e",
            "https://github.com/a/b c",
            "https://github.com/a_b/c",
            "https://github.com/a/" + "b".repeat(101),
        ).forEach { assertNull(RepositoryLink.parse(it), it) }
    }
}
