package io.github.snownumb.codeopolis.analysis

import com.sun.net.httpserver.HttpServer
import io.github.snownumb.codeopolis.domain.CloneLimits
import io.github.snownumb.codeopolis.domain.CloneRefusal
import io.github.snownumb.codeopolis.domain.Limit
import io.github.snownumb.codeopolis.domain.RepositoryLink
import io.github.snownumb.codeopolis.domain.Stage
import org.eclipse.jgit.api.Git
import org.eclipse.jgit.lib.CommitBuilder
import org.eclipse.jgit.lib.FileMode
import org.eclipse.jgit.lib.PersonIdent
import org.eclipse.jgit.lib.TreeFormatter
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertTimeoutPreemptively
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.extension.ExtendWith
import org.junit.jupiter.api.io.TempDir
import org.springframework.boot.test.system.CapturedOutput
import org.springframework.boot.test.system.OutputCaptureExtension
import tools.jackson.databind.json.JsonMapper
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.URI
import java.net.http.HttpClient
import java.nio.file.Path
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.ZoneOffset
import kotlin.io.path.createDirectories
import kotlin.io.path.exists
import kotlin.io.path.listDirectoryEntries
import kotlin.io.path.writeText

@ExtendWith(OutputCaptureExtension::class)
class RepositoryClonerTest {
    @TempDir
    lateinit var root: Path

    private val limits = CloneLimits(1_000_000, 10, 10, 2, Duration.ofSeconds(60))
    private var apiStatus = 200
    private var apiKilobytes = 1L

    private val api =
        HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0).apply {
            createContext("/") { exchange ->
                val bytes = """{"size": $apiKilobytes}""".toByteArray()
                exchange.sendResponseHeaders(apiStatus, bytes.size.toLong())
                exchange.responseBody.use { it.write(bytes) }
            }
            start()
        }

    private val author = PersonIdent("Автор", "author@example.test", Instant.EPOCH, ZoneOffset.UTC)
    private val source get() = root.resolve("source")
    private val work get() = root.resolve("work")

    @AfterEach
    fun stop() = api.stop(0)

    private fun sample(
        files: List<String> = listOf("README.md", "src/App.kt"),
        commits: Int = 2,
    ) {
        Git.init().setDirectory(source.toFile()).setInitialBranch("trunk").call().use { git ->
            repeat(commits) { number ->
                files.forEach { name ->
                    val file = source.resolve(name)
                    file.parent.createDirectories()
                    file.writeText("$name $number")
                }
                git.add().addFilepattern(".").call()
                git
                    .commit()
                    .setMessage("c$number")
                    .setAuthor(author)
                    .setCommitter(author)
                    .setSign(false)
                    .call()
            }
        }
    }

    private fun cloner(
        limits: CloneLimits = this.limits,
        clock: Clock = Clock.systemUTC(),
        remote: String = source.toUri().toString(),
    ) = RepositoryCloner(
        limits,
        GitHubSizeProbe(URI("http://127.0.0.1:${api.address.port}"), HttpClient.newHttpClient(), JsonMapper.shared()),
        work,
        clock,
    ) { remote }

    private val link = RepositoryLink("a", "b")

    private fun RepositoryCloner.cloneSample() = clone("https://github.com/a/b")

    private fun RepositoryCloner.headOfSample() = head(link, Duration.ofSeconds(30))

    private fun assertRefused(
        reason: CloneRefusal,
        outcome: CloneOutcome,
    ) {
        assertEquals(CloneOutcome.Refused(reason), outcome)
        assertTrue(!work.exists() || work.listDirectoryEntries().isEmpty(), "после отказа осталась папка")
    }

    @Test
    fun `клонирует основную ветку без рабочей копии и удаляет папку при закрытии`() {
        sample()
        val outcome = cloner().cloneSample() as CloneOutcome.Cloned
        outcome.use {
            assertTrue(it.repository.isBare)
            assertEquals("refs/heads/trunk", it.repository.fullBranch)
            assertFalse(it.directory.resolve("README.md").exists())
        }
        assertFalse(outcome.directory.exists())
    }

    @Test
    fun `сверяет голову основной ветки без клонирования`() {
        sample(commits = 3)
        val head = Git.open(source.toFile()).use { it.repository.resolve("HEAD").name }

        assertEquals(HeadOutcome.Found("trunk", head), cloner().headOfSample())
        assertFalse(work.exists(), "сверка головы создала папку")
    }

    @Test
    fun `называет репозиторий пропавшим только по ответам 401 и 404`() {
        listOf(401, 404).forEach {
            assertEquals(HeadOutcome.Refused(CloneRefusal.NotFound, gone = true), headOverHttp(it))
        }
        listOf(403, 301, 302).forEach {
            assertEquals(HeadOutcome.Refused(CloneRefusal.NotFound, gone = false), headOverHttp(it))
        }
        assertEquals(HeadOutcome.Refused(CloneRefusal.Unavailable), headOverHttp(500))
    }

    @Test
    fun `пишет в лог только класс сбоя, без адреса и текста`(output: CapturedOutput) {
        headOverHttp(500)
        cloneOverHttp(500)

        assertTrue("Клонирование не удалось" in output.all, output.all)
        assertFalse("a/b.git" in output.all, output.all)
        assertFalse("\tat " in output.all, output.all)
    }

    @Test
    fun `обрывает слишком длинный список ссылок при сверке`() {
        val advertisement = "001e# service=git-upload-pack\n0000" + "0".repeat(5000)
        val outcome = headOverHttp(200, advertisement.toByteArray(), limits.copy(maxBytes = 1000))

        assertEquals(HeadOutcome.Refused(CloneRefusal.TooLarge(Limit.SIZE)), outcome)
    }

    @Test
    fun `отвечает сроком, когда список ссылок не приходит вовремя`() {
        sample()
        val silent = ServerSocket(0)
        silent.use {
            val remote = "http://127.0.0.1:${silent.localPort}/a/b.git"
            assertTimeoutPreemptively(Duration.ofSeconds(10)) {
                val outcome = cloner(remote = remote).head(link, Duration.ofSeconds(1))
                assertEquals(HeadOutcome.Refused(CloneRefusal.Timeout), outcome)
            }
        }
    }

    @Test
    fun `сверяет пустой репозиторий`() {
        Git
            .init()
            .setDirectory(source.toFile())
            .call()
            .close()
        assertEquals(HeadOutcome.Refused(CloneRefusal.Empty), cloner().headOfSample())
    }

    @Test
    fun `сообщает этапы скачивания с числами`() {
        sample(commits = 3)
        val steps = mutableListOf<Triple<Stage, Int?, Int?>>()

        (cloner().clone("https://github.com/a/b") { stage, done, total -> steps += Triple(stage, done, total) } as CloneOutcome.Cloned)
            .close()

        assertEquals(Triple(Stage.DOWNLOADING, null, null), steps.first())
        assertTrue(steps.any { it.first == Stage.DOWNLOADING && (it.second ?: 0) > 0 }, "нет числа объектов: $steps")
    }

    @Test
    fun `убирает клоны, оставшиеся от прерванного запуска`() {
        val leftover = work.resolve("clone-123").createDirectories()
        leftover.resolve("pack").writeText("data")
        val foreign = work.resolve("keep").createDirectories()

        cloner().dropLeftovers()

        assertTrue(!leftover.exists(), "остаток не удалён")
        assertTrue(foreign.exists(), "удалена чужая папка")
    }

    @Test
    fun `отклоняет неверную ссылку до сети`() {
        assertRefused(CloneRefusal.InvalidLink, cloner().clone("https://gitlab.com/a/b"))
    }

    @Test
    fun `не находит репозиторий по ответу API`() {
        apiStatus = 404
        assertRefused(CloneRefusal.NotFound, cloner().cloneSample())
    }

    @Test
    fun `отказывает по размеру из API, не скачивая`() {
        apiKilobytes = 2000
        assertRefused(CloneRefusal.TooLarge(Limit.SIZE), cloner(remote = "file:///нет").cloneSample())
    }

    @Test
    fun `клонирует, когда API не отвечает о размере`() {
        sample()
        apiStatus = 403
        (cloner().cloneSample() as CloneOutcome.Cloned).close()
    }

    @Test
    fun `отказывает пустому репозиторию`() {
        Git
            .init()
            .setDirectory(source.toFile())
            .call()
            .close()
        assertRefused(CloneRefusal.Empty, cloner().cloneSample())
    }

    @Test
    fun `отвечает недоступностью, когда источник не открывается`() {
        assertRefused(CloneRefusal.Unavailable, cloner(remote = root.resolve("missing").toUri().toString()).cloneSample())
    }

    @Test
    fun `проверяет объём скачанного на диске`() {
        sample()
        assertRefused(CloneRefusal.TooLarge(Limit.SIZE), cloner(limits.copy(maxBytes = 2000)).cloneSample())
    }

    @Test
    fun `проверяет число коммитов`() {
        sample(commits = 3)
        assertRefused(CloneRefusal.TooLarge(Limit.COMMITS), cloner(limits.copy(maxCommits = 2)).cloneSample())
    }

    @Test
    fun `проверяет число файлов`() {
        sample(files = listOf("a", "b", "c"))
        assertRefused(CloneRefusal.TooLarge(Limit.FILES), cloner(limits.copy(maxFiles = 2)).cloneSample())
    }

    @Test
    fun `проверяет глубину папок`() {
        sample(files = listOf("a/b/c/d.txt"))
        assertRefused(CloneRefusal.TooLarge(Limit.DEPTH), cloner().cloneSample())
    }

    @Test
    fun `пропускает репозиторий ровно на границе лимитов`() {
        sample(files = listOf("a/b/c.txt", "d"), commits = 2)
        (cloner(limits.copy(maxCommits = 2, maxFiles = 2, maxDepth = 2)).cloneSample() as CloneOutcome.Cloned).close()
    }

    @Test
    fun `не укладывается в срок`() {
        sample()
        val ticking =
            object : Clock() {
                private var now = Instant.EPOCH

                override fun instant(): Instant = now.also { now = now.plusSeconds(100) }

                override fun getZone() = ZoneOffset.UTC

                override fun withZone(zone: java.time.ZoneId?) = this
            }
        assertRefused(CloneRefusal.Timeout, cloner(clock = ticking).cloneSample())
    }

    // Папки без файлов, ссылающиеся на одно поддерево: мелкий репозиторий с 10 в степени levels путей
    private fun folderBomb(levels: Int) {
        Git.init().setDirectory(source.toFile()).setInitialBranch("trunk").call().use { git ->
            val repository = git.repository
            repository.newObjectInserter().use { inserter ->
                var tree = inserter.insert(TreeFormatter())
                repeat(levels) {
                    val level = TreeFormatter()
                    repeat(10) { number -> level.append("d$number", FileMode.TREE, tree) }
                    tree = inserter.insert(level)
                }
                val commit = CommitBuilder()
                commit.setTreeId(tree)
                commit.author = author
                commit.committer = author
                commit.message = "bomb"
                val id = inserter.insert(commit)
                inserter.flush()
                repository.updateRef("refs/heads/trunk").apply { setNewObjectId(id) }.update()
            }
        }
    }

    @Test
    fun `не застревает на дереве из одних папок`() {
        folderBomb(9)
        assertTimeoutPreemptively(Duration.ofSeconds(20)) {
            assertRefused(CloneRefusal.TooLarge(Limit.FILES), cloner(limits.copy(maxDepth = 20)).cloneSample())
        }
    }

    @Test
    fun `не держит сообщения коммитов в памяти`() {
        val message = "a".repeat(5 * 1024 * 1024)
        Git.init().setDirectory(source.toFile()).setInitialBranch("trunk").call().use { git ->
            repeat(120) { number ->
                git
                    .commit()
                    .setMessage("$number $message")
                    .setAllowEmpty(true)
                    .setAuthor(author)
                    .setCommitter(author)
                    .setSign(false)
                    .call()
            }
        }
        val wide = limits.copy(maxBytes = 50_000_000, maxCommits = 200)
        (cloner(wide).cloneSample() as CloneOutcome.Cloned).close()
    }

    @Test
    fun `превращает нехватку памяти в отказ по размеру`() {
        sample()
        val failing =
            object : Clock() {
                private var calls = 0

                override fun instant(): Instant {
                    if (++calls > 1) throw OutOfMemoryError("проверка")
                    return Instant.EPOCH
                }

                override fun getZone() = ZoneOffset.UTC

                override fun withZone(zone: java.time.ZoneId?) = this
            }
        assertRefused(CloneRefusal.TooLarge(Limit.SIZE), cloner(clock = failing).cloneSample())
    }

    @Test
    fun `берёт только основную ветку без тегов`() {
        sample()
        Git.open(source.toFile()).use { git ->
            git.branchCreate().setName("side").call()
            git
                .tag()
                .setName("v1")
                .setAnnotated(false)
                .call()
        }
        (cloner().cloneSample() as CloneOutcome.Cloned).use { cloned ->
            val names =
                cloned.repository.refDatabase.refs
                    .map { it.name }
                    .filter { it != "HEAD" }
            assertEquals(listOf("refs/heads/trunk"), names)
        }
    }

    private fun headOverHttp(
        status: Int,
        body: ByteArray = ByteArray(0),
        limits: CloneLimits = this.limits,
    ) = overHttp(status, body, limits) { it.head(link, Duration.ofSeconds(30)) }

    private fun <T> overHttp(
        status: Int,
        body: ByteArray,
        limits: CloneLimits,
        call: (RepositoryCloner) -> T,
    ): T {
        apiStatus = 403
        val git =
            HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0).apply {
                createContext("/") { exchange ->
                    if (status in 300..399) exchange.responseHeaders.add("Location", "http://127.0.0.1:1/x")
                    val type = "application/x-git-upload-pack-advertisement"
                    exchange.responseHeaders.add("Content-Type", type)
                    exchange.sendResponseHeaders(status, if (body.isEmpty()) -1 else body.size.toLong())
                    exchange.responseBody.use { it.write(body) }
                }
                start()
            }
        try {
            return call(cloner(limits, remote = "http://127.0.0.1:${git.address.port}/a/b.git"))
        } finally {
            git.stop(0)
        }
    }

    private fun cloneOverHttp(
        status: Int,
        body: ByteArray = ByteArray(0),
        limits: CloneLimits = this.limits,
    ) = overHttp(status, body, limits) { it.cloneSample() }

    @Test
    fun `отвечает не найден на отказ git-сервера и переезд`() {
        listOf(401, 404, 301, 302).forEach { assertRefused(CloneRefusal.NotFound, cloneOverHttp(it)) }
    }

    @Test
    fun `обрывает слишком длинный список ссылок`() {
        val advertisement = "001e# service=git-upload-pack\n0000" + "0".repeat(5000)
        val small = limits.copy(maxBytes = 1000)
        assertRefused(CloneRefusal.TooLarge(Limit.SIZE), cloneOverHttp(200, advertisement.toByteArray(), small))
    }
}
