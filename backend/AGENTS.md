# Бэкенд: правила

Общие правила в [../AGENTS.md](../AGENTS.md), слои в [../docs/architecture.md](../docs/architecture.md).

## Технологии

- Kotlin и Spring Boot 4 (webmvc), корутины, JGit, прогресс по SSE, Spring Data MongoDB. JPA и реляционной базы нет.
- Версии библиотек берутся из BOM Spring Boot; остальное в `gradle/libs.versions.toml`.
- BOM подключён через `platform(...)`. Плагин `io.spring.dependency-management` не добавлять: с ним падает ktlint.
- Тесты: JUnit, MockK, Testcontainers. Моки вместо MongoDB в тестах хранения не используются.

## Архитектура

- `domain` не зависит от `api`, `analysis` и Spring Data; это проверяет `ArchitectureTest`.
- Разбор получает файлы только через интерфейс `FileSource`.
- HTTP живёт под `/api`: по этому префиксу проксирует nginx.
- Ошибки отдаются как problem+json без текста исключения.
- Настройки приходят из окружения; значений по умолчанию с паролями нет.

## Скиллы

| Когда | Скилл |
| --- | --- |
| Новый эндпоинт | `spring-mvc-webflux-api-builder` |
| Тесты | `kotlin-spring-test` |
| Схема и запросы MongoDB | `mongodb-schema-design`, `mongodb-query-optimizer`, `mongodb-connection` |
| JSON и DTO | `jackson-kotlin-serialization-specialist` |
| Конфигурация | `configuration-properties-profiles-kotlin-safe` |
| Контекст не поднимается, AOP не срабатывает | `spring-context-di-reasoning`, `kotlin-spring-proxy-compatibility` |
| Сборка Gradle | `gradle-kotlin-dsl-doctor` |
| Ревью и безопасность внешнего ввода | `spring-kotlin-code-review`, `security-engineer` |
