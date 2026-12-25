# History Analysis Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** из клона репозитория получить город (шаги, здания, авторы) по согласованным правилам или отказ с причиной (CODP-8).

**Architecture:** правила города живут в `domain` и не знают о Git (`HistoryBuilder`); ленту, переименования, строки и авторов читает из клона `GitFileSource` в `analysis` через интерфейс `FileSource`; `RepositoryAnalyzer` соединяет их и переводит сбои в отказы.

**Tech Stack:** Kotlin 2.4, Spring Boot 4.2, JGit 7.8.1, JUnit из BOM. Новых зависимостей нет.

**Spec:** `docs/superpowers/specs/2026-12-24-history-rules-design.md`; пределы и форма города: `docs/superpowers/specs/2026-12-24-data-model-design.md`

## Global Constraints

- `domain` не зависит от `api`, `analysis`, Spring Data и JGit
- Адреса авторов не сохраняются, не логируются и не попадают в `City`
- Текст исключений и пути сервера не попадают в причину отказа
- Пределы: 1 000 000 событий и записей цепочек путей, 50 000 уникальных путей, 8 МБ их суммарной длины, 4 КБ на путь, 10 000 авторов, 200 символов имени, 5 МБ на подсчёт строк
- Переименования: порог 50, предел неточного поиска 1000; срок разбора 5 минут
- Комментарии по-русски и только о причинах; тесты без сети; проверка: `cd backend && ./gradlew build`

## Review Focus

- Большой коммит с переносом и правками сверх предела 1000: шаг помечен, разбор не падает (Task 4)
- Срок истёк во время поиска переименований: отказ по сроку, а не шаг без изменений (Task 4)
- Имя файла не в UTF-8 или с переводом строки: разбор не падает (Task 3)
- Гигантский репозиторий из одинаковых файлов, перенесённых разом: спаривание не квадратичное по памяти (Task 4)
- История без единого учитываемого файла: отказ «нет файлов», а не пустой город (Task 1)

## Files

Пути от `backend/src/main/kotlin/io/github/snownumb/codeopolis/`, тесты зеркально в `src/test/kotlin/...`.

| Файл | Отвечает за |
| --- | --- |
| `domain/City.kt` | `City`, `Step`, `Building`, `PathAt`, `Event` |
| `domain/FileSource.kt` | вход разбора: шаги и изменения |
| `domain/CountedPaths.kt` | какие пути попадают в город |
| `domain/HistoryBuilder.kt` | участки, события, подписи, пределы |
| `domain/Authors.kt` | склейка и показ имён |
| `analysis/GitFileSource.kt` | лента первых родителей, строки |
| `analysis/RenamePairing.kt` | переименования одного шага |
| `analysis/StepAuthors.kt` | авторы, впервые вошедшие в ветку |
| `analysis/RepositoryAnalyzer.kt` | соединение и отказы |
| `analysis/AnalysisConfiguration.kt` | настройки `codeopolis.analysis` |

---

### Task 1: город из шагов (участки и события)

**Files:** Create `domain/City.kt`, `domain/CountedPaths.kt`, `domain/HistoryBuilder.kt`; Modify `domain/FileSource.kt`, `domain/CloneRefusal.kt`, `domain/CloneLimits.kt` (здесь объявлен `Limit`), `api/RepositoryController.kt`; Test `domain/HistoryBuilderTest.kt`, `domain/CountedPathsTest.kt`, `ArchitectureTest.kt`, `api/RepositoryControllerTest.kt`

**Interfaces (Produces):**

```kotlin
data class City(val authors: List<String>, val steps: List<Step>, val buildings: List<Building>)
data class Step(val time: Long, val authors: List<Int>, val renamesIncomplete: Boolean)
data class Building(val paths: List<PathAt>, val events: List<Event>)
data class PathAt(val step: Int, val path: String)
data class Event(val step: Int, val value: Int) // строки; REMOVED=-1, BINARY=-2, UNCOUNTED=-3

interface FileSource {
    val length: Int
    fun history(wanted: (String) -> Boolean, consume: (SourceStep) -> Unit)
}
data class SourceStep(val time: Long, val authors: List<Person>, val changes: List<FileChange>, val renamesIncomplete: Boolean)
data class Person(val name: String, val email: String)
sealed interface Content { data class Lines(val count: Int) : Content; data object Binary : Content; data object Uncounted : Content }
sealed interface FileChange {
    data class Added(val path: String, val content: Content) : FileChange
    data class Modified(val path: String, val content: Content) : FileChange
    data class Renamed(val from: String, val to: String, val content: Content?) : FileChange // null: содержимое прежнее
    data class Removed(val path: String) : FileChange
}
object CountedPaths { fun isCounted(path: String): Boolean }
class HistoryBuilder(limits: HistoryLimits, clock: Clock) { fun add(step: SourceStep); fun build(): City }
class HistoryRefused(val reason: CloneRefusal) : RuntimeException()
data class HistoryLimits(val maxEvents: Int, val maxPaths: Int, val maxPathBytes: Long, val maxPathLength: Int, val maxAuthors: Int, val maxNameLength: Int)
```

`CloneRefusal` получает `NoFiles`; `Limit` получает `EVENTS, PATHS, PATHS_LENGTH, PATH_LENGTH, AUTHORS`. В `RepositoryController` `NoFiles` отвечает 422 с `reason` `NO_FILES`.

- [ ] **Step 1:** тесты `HistoryBuilderTest`:
  - `удалённый и вернувшийся файл получает прежний участок` — Added a, Removed a, Added a → одно здание, события `[0,10] [1,-1] [2,3]`
  - `новый файл на освобождённом переименованием пути это новое здание` — Added a; Renamed a→b; Added a → два здания, пути первого `[0,a] [1,b]`
  - `удаление и добавление одного пути в шаге применяются по порядку` (смена типа) → одно здание
  - `новые здания одного шага идут по пути побайтно`
  - `переименование без правок пишет только путь`
  - `шаг без изменений не попадает в ленту`
  - `подпись не убывает и не из будущего` — времена 100, 50, дата из 2099 → 100, 100, 100; первый шаг из будущего получает время часов
  - `без единого шага это отказ NoFiles`
  - `пути с разным регистром это разные здания`
  - `два Added одного пути в шаге дают одно здание` (разные байтовые имена дают одну строку): второй считается как `Modified`
  - в `RepositoryControllerTest`: `NoFiles` отвечает 422 с `NO_FILES`
- [ ] **Step 2:** тесты `CountedPathsTest`: `packages/a/dist/x.js`, `node_modules/x`, `a/yarn.lock`, `app.min.js`, `app.js.map` не считаются; `Dist/x`, `vendors/x`, `src/lock.kt` считаются
- [ ] **Step 3:** в `ArchitectureTest` правило `domain does not know about JGit`
- [ ] **Step 4:** `./gradlew test` → FAIL (нет классов)
- [ ] **Step 5:** реализовать; участки это `live: путь → здание` и `removed: путь → здание`, переименование убирает `removed[from]`; в шаге сначала удаления и старые пути
- [ ] **Step 6:** `./gradlew build` → PASS; commit `feat(analysis): …`

### Task 2: авторы и пределы

**Files:** Create `domain/Authors.kt`; Modify `domain/HistoryBuilder.kt`; Test `domain/HistoryBuilderTest.kt`

**Interfaces:** Consumes `Person`, `HistoryLimits`. Produces: `City.authors` по элементу на человека, номера в `Step.authors` без повторов.

- [ ] **Step 1:** тесты:
  - `адрес без учёта регистра это один человек, имя берётся самое позднее`
  - `одинаковые имена с разными адресами это два элемента`
  - `имя в виде адреса теряет домен` — `ivan@corp.test` → `ivan`
  - `имя длиннее 200 символов обрезается`
  - `City не содержит адресов` — в `toString()` нет `@`
  - по тесту на каждый предел с маленькими значениями: `EVENTS` (считает и записи путей), `PATHS`, `PATHS_LENGTH`, `PATH_LENGTH`, `AUTHORS` → `HistoryRefused(TooLarge(...))` в момент превышения, из `add`
- [ ] **Step 2:** `./gradlew test` → FAIL
- [ ] **Step 3:** реализовать
- [ ] **Step 4:** `./gradlew build` → PASS; commit

### Task 3: лента, строки и пределы шага

**Files:** Create `analysis/GitFileSource.kt`; Test `analysis/GitFileSourceTest.kt`, `analysis/SampleRepository.kt` (помощник: коммиты, ветки, мержи JGit во временной папке)

**Interfaces:** Produces `class GitFileSource(repository: Repository, settings: SourceSettings, deadline: Instant, clock: Clock) : FileSource` и `data class SourceSettings(val maxCountedBytes: Long, val renameLimit: Int, val maxStepEntries: Int)`; `length` это длина цепочки первых родителей. `consume` вызывается ровно `length` раз, в том числе для коммита без учитываемых изменений (пустой `changes`).

- [ ] **Step 1:** тесты:
  - `идёт по первым родителям от корня` — мерж ветки из двух коммитов даёт один шаг; корень отдаёт все файлы как `Added`
  - `порядок не зависит от дат коммитов`
  - `consume вызывается для каждого коммита цепочки`
  - `строки`: `"a\nb"` → 2, `"a\n"` → 1, `""` → 0, файл с нулевым байтом → `Binary`, текст больше предела → `Uncounted`, двоичный больше предела → `Binary`
  - `смена только прав не изменение`
  - `симлинк и сабмодуль пропускаются`; файл, ставший симлинком, даёт `Removed`
  - `исключённые пути не отдаются`; перенос из `vendor` в `src` это `Added`, из `src` в `vendor` это `Removed`
  - `имя не в UTF-8 и имя с переводом строки разбираются без исключения` (дерево собрано `TreeFormatter`)
  - `шаг сверх предела записей отказывает, не собрав список`: дерево из общих поддеревьев с `maxStepEntries = 10` → `HistoryRefused(TooLarge(EVENTS))`
  - `истёкший срок обрывает обход деревьев` → `HistoryRefused(Timeout)`
- [ ] **Step 2:** `./gradlew test` → FAIL
- [ ] **Step 3:** реализовать: `RevWalk.setFirstParent(true)` до `markStart`, порядок `RevSort.REVERSE`; разница деревьев своим циклом `TreeWalk.next()` с `isRecursive = false`, ручным `enterSubtree()` и `TreeFilter.ANY_DIFF`, в исключённые папки не заходить, на каждой записи проверять срок и предел; корень против `EmptyTreeIterator`; `DiffFormatter` не использовать: он превращает отмену в пустой список. Двоичность проверяется раньше размера (`RawText.isBinary(loader.openStream())`), текст больше предела целиком не читается
- [ ] **Step 4:** `./gradlew build` → PASS; commit

### Task 4: переименования

**Files:** Create `analysis/RenamePairing.kt`; Modify `analysis/GitFileSource.kt`; Test `analysis/RenamePairingTest.kt`

**Interfaces:** Produces `class RenamePairing(renameLimit: Int) { fun pair(entries: List<DiffEntry>, reader: ObjectReader, monitor: ProgressMonitor): Paired }`, где `data class Paired(val entries: List<DiffEntry>, val incomplete: Boolean)`.

- [ ] **Step 1:** тесты:
  - `перенос папки без правок распознаётся целиком`, в том числе при `renameLimit = 1`
  - `два одинаковых LICENSE уходят по одному в ближайший путь` — `a/LICENSE, b/LICENSE` → `c/a/LICENSE, c/b/LICENSE`, ни одного удаления
  - `пустые файлы не спариваются`
  - `копия удалённого файла это добавление`
  - `переименование с малой правкой по сходству`; переписанный файл это `Removed` и `Added`
  - `сверх предела шаг помечен, следующий шаг нет`
  - `отменённый поиск бросает HistoryRefused(Timeout)`
  - `двадцать тысяч одинаковых файлов переносится` — 20 000 удалений и 20 000 добавлений одного blob дают 20 000 переименований быстрее 10 секунд
- [ ] **Step 2:** `./gradlew test` → FAIL
- [ ] **Step 3:** реализовать: точные пары своим кодом: внутри группы одного blob id корзины по окончанию пути от самого длинного к самому короткому, внутри корзины один к одному по порядку путей, без матрицы всех пар; остаток отдаётся новому на каждый шаг `RenameDetector(reader, Config().get(DiffConfig.KEY))`, чтобы конфиг окружения не влиял, с `setRenameScore(50)` и `setRenameLimit`; `COPY` → `Added`; `isOverRenameLimit` → `incomplete`
- [ ] **Step 4:** `./gradlew build` → PASS; commit

### Task 5: авторы шага

**Files:** Create `analysis/StepAuthors.kt`; Modify `analysis/GitFileSource.kt`; Test `analysis/StepAuthorsTest.kt`

**Interfaces:** Produces `class StepAuthors(repository: Repository, chain: List<ObjectId>, deadline: Instant, clock: Clock) { fun of(index: Int): List<Person> }`; `of` вызывается по порядку для каждого коммита цепочки.

- [ ] **Step 1:** тесты:
  - `у мержа авторы коммитов влитой ветки, не сам мерж`
  - `коммит приписывается одному, самому раннему шагу` — ветка влита дважды
  - `обратный мерж основной ветки в рабочую не дублирует авторов`
  - `без других авторов берётся автор мержа`
  - `соавторы из Co-authored-by добавляются` с адресом для склейки
  - `истёкший срок обрывает обход влитой ветки` → `HistoryRefused(Timeout)`
- [ ] **Step 2:** `./gradlew test` → FAIL
- [ ] **Step 3:** реализовать одним проходом: коммиты цепочки заранее помечены посещёнными, из остальных родителей обход до посещённых; даты не участвуют
- [ ] **Step 4:** `./gradlew build` → PASS; commit

### Task 6: соединение, отказы, настройки

**Files:** Modify `analysis/RepositoryAnalyzer.kt`, `src/main/resources/application.yaml`, `docs/architecture.md`; Create `analysis/AnalysisConfiguration.kt`; Test `analysis/RepositoryAnalyzerTest.kt`

**Interfaces:** Produces

```kotlin
sealed interface AnalysisOutcome {
    data class Analyzed(val city: City) : AnalysisOutcome
    data class Refused(val reason: CloneRefusal) : AnalysisOutcome
}
fun interface AnalysisProgress { fun step(done: Int, total: Int) }
class RepositoryAnalyzer(
    private val sources: (Repository, Instant) -> FileSource,
    private val limits: HistoryLimits,
    private val timeout: Duration,
    private val clock: Clock,
) { fun analyze(repository: Repository, progress: AnalysisProgress): AnalysisOutcome }
```

Настройки `codeopolis.analysis`: `max-events`, `max-paths`, `max-path-bytes`, `max-path-length`, `max-authors`, `max-name-length`, `max-counted-size`, `rename-limit`, `max-step-entries` (100 000), `timeout`. Интерфейс для задания разбора появится в CODP-30.

- [ ] **Step 1:** тесты: репозиторий с корнем, веткой, мержем и переносом даёт ожидаемый `City` целиком; `progress` доходит до `total`; часы, уходящие за срок посреди ленты → `Refused(Timeout)`; `OutOfMemoryError` из источника → `Refused(TooLarge(SIZE))`; повреждённый объект → `Refused(Unavailable)` без текста исключения
- [ ] **Step 2:** `./gradlew test` → FAIL
- [ ] **Step 3:** реализовать; тесты подменяют `sources`
- [ ] **Step 4:** `./gradlew build` и `docker compose config -q` → PASS; commit

### Task 7: замер

**Files:** Create `analysis/CityJson.kt` в тестах (форма из документа хранения; рабочий сериализатор делает CODP-9), `analysis/AnalysisMeasurementTest.kt` (запускается только с `-Dcodeopolis.measure=true`, для чего `build.gradle.kts` передаёт свойство в тесты); Modify `docs/superpowers/specs/2026-12-24-data-model-design.md`

- [ ] **Step 0:** тест `город пишется массивами, как в документе хранения` сравнивает вывод с примером из спецификации; сначала FAIL, затем PASS
- [ ] **Step 1:** тест строит JGit синтетическую историю: 10 000 коммитов, 2 000 файлов, по 20 изменений на коммит, каждый сотый переносит папку; печатает время, пик памяти, число событий и размер JSON после gzip. Скачивать ничего не нужно
- [ ] **Step 2:** `./gradlew test -Dcodeopolis.measure=true --tests '*AnalysisMeasurementTest'` при свободной машине → строки с цифрами
- [ ] **Step 3:** заменить в документе хранения оценки из раздела «Не измерено» на цифры; если срок или пределы не держатся, остановиться и спросить владельца
- [ ] **Step 4:** `./gradlew build` → PASS; commit

## После всех задач

Слепое ревью ветки одним агентом, `playbook gate --base <SHA dev>`, задачу CODP-8 в «Ревью». Вливание в `dev` и push по слову владельца.
