# Клонирование репозитория по ссылке: план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development или superpowers:executing-plans, задача за задачей.

**Цель:** по ссылке GitHub получить bare-клон во временной папке или отказ с причиной.

**Устройство:** правила ссылки, лимиты и отказы лежат в `domain`; сеть и JGit в `analysis`. Все соединения JGit идут через свою фабрику, которая пускает только к запрошенному репозиторию и считает байты и срок.

**Стек:** Kotlin, Spring Boot 4, JGit `7.8.1.202611041320-r`, `java.net.http`, Jackson 3, JUnit, `com.sun.net.httpserver` в тестах.

**Проект решения:** `docs/superpowers/specs/2026-12-24-repo-clone-design.md`

## Общие требования

- Пути ниже от `backend/src/main/kotlin/io/github/snownumb/codeopolis/`, тесты в таком же пути под `src/test/`
- Только `https://github.com/<владелец>/<репозиторий>`, перенаправления за пределы этого адреса запрещены
- Лимиты: 200 МБ, 10 000 коммитов, 20 000 файлов, глубина 32, 2 минуты на всё
- Клон bare, только основная ветка, без тегов
- Тесты без сети; причина отказа без текста исключения и путей сервера
- Проверка каждой задачи: `./gradlew build`; сообщения коммитов по правилам репозитория

## На что смотреть при ревью

- Пустой репозиторий: отказ `Empty`, а не падение
- Основная ветка не `main` и не `master`: берётся та, на которую смотрит `HEAD`
- `GitHub.com` и пробелы по краям ссылки принимаются
- Имя репозитория `.` или `..`: отказ `InvalidLink`
- Отказ на любом шаге не оставляет папку на диске

---

### Задача 1: ссылка, лимиты, отказы

**Файлы:** создать `domain/RepositoryLink.kt`, `domain/CloneLimits.kt`, `domain/CloneRefusal.kt`; тест `domain/RepositoryLinkTest.kt`.

**Отдаёт:**

```kotlin
data class RepositoryLink(val owner: String, val name: String) {
    val url: String // https://github.com/owner/name.git
    companion object { fun parse(input: String): RepositoryLink? }
}
data class CloneLimits(val maxBytes: Long, val maxCommits: Int, val maxFiles: Int, val maxDepth: Int, val timeout: Duration)
enum class Limit { SIZE, COMMITS, FILES, DEPTH }
sealed interface CloneRefusal {
    data object InvalidLink; data object NotFound; data object Empty
    data class TooLarge(val limit: Limit); data object Timeout; data object Unavailable
}
```

- [ ] Тест: принимаются `https://github.com/a/b`, `.../b.git`, `.../b/`, `" https://GitHub.com/a/b "`; `null` для `http://`, `git@github.com:a/b`, `https://gitlab.com/a/b`, `https://github.com.evil.io/a/b`, `https://user@github.com/a/b`, `:443`, `?x=1`, `#x`, `/a`, `/a/b/c`, `/a/..`, `/a/.`, пробел внутри
- [ ] Увидеть падение, реализовать: разбор через `java.net.URI`, имя `[A-Za-z0-9._-]{1,100}`, владелец `[A-Za-z0-9-]{1,39}`
- [ ] `./gradlew build`, коммит `feat(analysis)`

### Задача 2: размер через GitHub API

**Файлы:** создать `analysis/GitHubSizeProbe.kt`; тест `analysis/GitHubSizeProbeTest.kt`.

**Отдаёт:**

```kotlin
sealed interface SizeAnswer { data class Known(val bytes: Long); data object Missing; data object Unknown }
class GitHubSizeProbe(baseUri: URI, client: HttpClient, mapper: JsonMapper) {
    fun sizeOf(link: RepositoryLink, timeout: Duration): SizeAnswer
}
```

- [ ] Тесты на локальном `HttpServer`: 200 с `{"size": 2048}` даёт `Known(2097152)`; 404 и 301 дают `Missing`; 403, 429, 500, не-JSON, ответ дольше тайм-аута дают `Unknown`; путь запроса `/repos/a/b`
- [ ] Увидеть падение, реализовать (`size` у GitHub в килобайтах, перенаправления `HttpClient.Redirect.NEVER`)
- [ ] `./gradlew build`, коммит `feat(analysis)`

### Задача 3: охрана соединений JGit

**Файлы:** изменить `backend/gradle/libs.versions.toml`, `backend/build.gradle.kts` (JGit); создать `analysis/GuardedConnectionFactory.kt`; тест `analysis/GuardedConnectionFactoryTest.kt`.

**Отдаёт:**

```kotlin
class ForbiddenAddressException : IOException()
class BudgetExceededException(val refusal: CloneRefusal) : IOException()
class CloneBudget(maxBytes: Long, deadline: Instant, clock: Clock) {
    fun spend(bytes: Int) // бросает BudgetExceededException
    fun expired(): Boolean
    var exceeded: CloneRefusal? // причина переживает обёртки JGit
}
class GuardedConnectionFactory(allowedPrefix: String, budget: CloneBudget, delegate: HttpConnectionFactory) : HttpConnectionFactory
```

- [ ] Тесты: `create` для `<prefix>info/refs` проходит; для другого хоста, другого репозитория, `http://`, `<prefix>../x` бросает `ForbiddenAddressException`; чтение потока сверх `maxBytes` даёт `TooLarge(SIZE)`, после срока `Timeout`
- [ ] Увидеть падение, реализовать: обёртка `HttpConnection by delegate`, переопределён `getInputStream`; `allowedPrefix` это `link.url + "/"`
- [ ] `./gradlew build`, коммит `feat(analysis)`

### Задача 4: клонирование с лимитами

**Файлы:** создать `analysis/RepositoryCloner.kt`; тест `analysis/RepositoryClonerTest.kt`.

**Берёт:** всё из задач 1–3. **Отдаёт:**

```kotlin
sealed interface CloneOutcome {
    class Cloned(val repository: Repository, val directory: Path) : AutoCloseable // close удаляет папку
    data class Refused(val reason: CloneRefusal)
}
class RepositoryCloner(limits: CloneLimits, probe: GitHubSizeProbe, workDir: Path, clock: Clock, remote: (RepositoryLink) -> String) {
    fun clone(input: String): CloneOutcome
}
```

Порядок: разбор ссылки, `probe` (больше лимита: `TooLarge(SIZE)`, `Missing`: `NotFound`, `Unknown`: дальше), `ls-remote` за веткой `HEAD`, `CloneCommand` (`setBare`, `setNoTags`, `setCloneAllBranches(false)`, одна ветка), `ProgressMonitor.isCancelled` по сроку, затем размер папки, коммиты (`RevWalk`), файлы и глубина (`TreeWalk`). Имена методов JGit сверить по jar перед кодом.

- [ ] Тесты: `remote` указывает на репозиторий-образец, созданный JGit, `probe` смотрит на локальный `HttpServer`. По тесту на `Cloned` (ветка `trunk`, файлов на диске нет, `close` удаляет папку), `Empty`, `InvalidLink`, `NotFound`, каждый `Limit`, `Timeout` (часы уже за сроком); после каждого отказа `workDir` пуст
- [ ] Увидеть падение, реализовать
- [ ] `./gradlew build`, коммит `feat(analysis)`

### Задача 5: настройки и описание

**Файлы:** создать `analysis/CloneConfiguration.kt`; изменить `backend/src/main/resources/application.yaml`, `docs/architecture.md`, `.env.example` не меняется.

- [ ] Тест в `CodeopolisApplicationTest`: контекст отдаёт бин `RepositoryCloner` с `maxCommits == 10000`
- [ ] Свойства `codeopolis.clone.*` через `@ConfigurationProperties`, значения из общих требований в `application.yaml`
- [ ] В `docs/architecture.md` абзац о том, что клонирование с лимитами готово
- [ ] `./gradlew build`, `docker compose config -q`, коммит `feat(analysis)`
