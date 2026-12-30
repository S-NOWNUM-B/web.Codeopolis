package io.github.snownumb.codeopolis.analysis

import io.github.snownumb.codeopolis.domain.CloneRefusal
import io.github.snownumb.codeopolis.domain.Limit
import io.github.snownumb.codeopolis.domain.Stage
import org.eclipse.jgit.api.TransportConfigCallback
import org.eclipse.jgit.internal.JGitText
import org.eclipse.jgit.lib.ProgressMonitor
import org.eclipse.jgit.transport.TransportHttp
import org.eclipse.jgit.transport.http.HttpConnection
import org.eclipse.jgit.transport.http.HttpConnectionFactory
import java.io.FilterInputStream
import java.io.IOException
import java.io.InputStream
import java.net.Proxy
import java.net.URL
import java.time.Clock
import java.time.Instant

class ForbiddenAddressException : IOException("Адрес вне запрошенного репозитория")

class BudgetExceededException(
    val refusal: CloneRefusal,
) : IOException("Превышен лимит клонирования")

// Общий на все соединения одного клонирования запас объёма и времени
class CloneBudget(
    private val maxBytes: Long,
    private val deadline: Instant,
    private val clock: Clock,
) {
    private var spent = 0L

    // JGit заворачивает исключения по-своему, поэтому причина и код ответа запоминаются здесь
    var exceeded: CloneRefusal? = null
        private set
    var lastStatus: Int? = null

    fun expired(): Boolean = clock.instant().isAfter(deadline)

    fun spend(bytes: Int) {
        spent += bytes
        val refusal =
            when {
                spent > maxBytes -> CloneRefusal.TooLarge(Limit.SIZE)
                expired() -> CloneRefusal.Timeout
                else -> return
            }
        exceeded = refusal
        throw BudgetExceededException(refusal)
    }
}

// Без HTTP-транспорта фабрика не действует, например когда настройки git подменили адрес на SSH
fun guarded(
    url: String,
    factory: HttpConnectionFactory,
) = TransportConfigCallback { transport ->
    when {
        transport is TransportHttp -> transport.setHttpConnectionFactory(factory)
        url.startsWith("http") -> throw ForbiddenAddressException()
    }
}

// Распаковка дельт не смотрит на isCancelled, но сообщает о каждой: прерывается отсюда
class DeadlineMonitor(
    private val budget: CloneBudget,
    private val progress: CloneProgress = CloneProgress { _, _, _ -> },
) : ProgressMonitor {
    // null значит задача, числа которой пользователю ничего не говорят: например, подготовка на сервере
    private var stage: Stage? = null
    private var total: Int? = null
    private var done = 0

    override fun isCancelled(): Boolean = budget.expired()

    override fun start(totalTasks: Int) = Unit

    override fun beginTask(
        title: String,
        totalWork: Int,
    ) {
        budget.spend(0)
        stage =
            when (title) {
                JGitText.get().receivingObjects -> Stage.DOWNLOADING
                JGitText.get().resolvingDeltas -> Stage.RESOLVING
                else -> null
            }
        total = totalWork.takeIf { it != ProgressMonitor.UNKNOWN }
        done = 0
        report()
    }

    override fun update(completed: Int) {
        budget.spend(0)
        done += completed
        report()
    }

    override fun endTask() {
        stage = null
    }

    override fun showDuration(enabled: Boolean) = Unit

    private fun report() {
        stage?.let { progress.step(it, done, total) }
    }
}

// Все запросы JGit, включая перенаправления, проходят через create: чужой адрес не открывается
class GuardedConnectionFactory(
    private val allowedPrefix: String,
    private val budget: CloneBudget,
    private val delegate: HttpConnectionFactory,
) : HttpConnectionFactory {
    override fun create(url: URL): HttpConnection = Guarded(delegate.create(checked(url)), budget)

    override fun create(
        url: URL,
        proxy: Proxy,
    ): HttpConnection = Guarded(delegate.create(checked(url), proxy), budget)

    private fun checked(url: URL): URL {
        val path = url.path
        if (!url.toString().startsWith(allowedPrefix) || ".." in path.split("/") || "%" in path) throw ForbiddenAddressException()
        return url
    }

    private class Guarded(
        private val connection: HttpConnection,
        private val budget: CloneBudget,
    ) : HttpConnection by connection {
        override fun getResponseCode(): Int = connection.responseCode.also { budget.lastStatus = it }

        override fun getInputStream(): InputStream = Metered(connection.inputStream, budget)
    }

    private class Metered(
        stream: InputStream,
        private val budget: CloneBudget,
    ) : FilterInputStream(stream) {
        override fun read(): Int = super.read().also { if (it >= 0) budget.spend(1) }

        override fun read(
            buffer: ByteArray,
            offset: Int,
            length: Int,
        ): Int = super.read(buffer, offset, length).also { if (it > 0) budget.spend(it) }
    }
}
