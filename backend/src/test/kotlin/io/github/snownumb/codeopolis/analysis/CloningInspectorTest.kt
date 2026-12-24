package io.github.snownumb.codeopolis.analysis

import io.github.snownumb.codeopolis.domain.CloneRefusal
import io.github.snownumb.codeopolis.domain.Inspection
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertThrows
import org.junit.jupiter.api.Test
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread

class CloningInspectorTest {
    @Test
    fun `не берёт новый разбор, пока заняты все места`() {
        val entered = CountDownLatch(1)
        val release = CountDownLatch(1)
        val inspector =
            CloningInspector(1) {
                entered.countDown()
                release.await(5, TimeUnit.SECONDS)
                CloneOutcome.Refused(CloneRefusal.NotFound)
            }
        val first = thread { inspector.inspect("a") }
        entered.await(5, TimeUnit.SECONDS)

        assertEquals(Inspection.Busy, inspector.inspect("b"))

        release.countDown()
        first.join()
        assertEquals(Inspection.Refused(CloneRefusal.NotFound), inspector.inspect("c"))
    }

    @Test
    fun `освобождает место, когда разбор упал`() {
        var calls = 0
        val inspector =
            CloningInspector(1) {
                check(++calls > 1) { "диск полон" }
                CloneOutcome.Refused(CloneRefusal.NotFound)
            }

        assertThrows(IllegalStateException::class.java) { inspector.inspect("a") }

        assertEquals(Inspection.Refused(CloneRefusal.NotFound), inspector.inspect("b"))
    }
}
