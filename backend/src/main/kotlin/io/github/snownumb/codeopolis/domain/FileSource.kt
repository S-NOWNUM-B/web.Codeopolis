package io.github.snownumb.codeopolis.domain

// Разбор не знает, откуда берутся файлы: источник отдаёт готовые шаги по порядку
interface FileSource {
    val length: Int

    // Исключённые пути источник отсеивает сам: иначе он считал бы их строки и искал переименования впустую
    fun history(
        wanted: (String) -> Boolean,
        consume: (SourceStep) -> Unit,
    )
}

// authors идут от ранних коммитов к поздним: город показывает имя из последнего
data class SourceStep(
    val time: Long,
    val authors: List<Person>,
    val changes: List<FileChange>,
    val renamesIncomplete: Boolean,
)

// Адрес нужен только для склейки авторов и в город не переходит
data class Person(
    val name: String,
    val email: String,
)

sealed interface Content {
    data class Lines(
        val count: Int,
    ) : Content

    data object Binary : Content

    data object Uncounted : Content
}

sealed interface FileChange {
    data class Added(
        val path: String,
        val content: Content,
    ) : FileChange

    data class Modified(
        val path: String,
        val content: Content,
    ) : FileChange

    // content = null: содержимое прежнее
    data class Renamed(
        val from: String,
        val to: String,
        val content: Content?,
    ) : FileChange

    data class Removed(
        val path: String,
    ) : FileChange
}
