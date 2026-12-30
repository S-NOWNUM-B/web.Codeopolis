# План: API разбора и прогресс

Спецификации: [задание разбора](../specs/2026-12-24-analysis-jobs-design.md), [хранение](../specs/2026-12-24-data-model-design.md). Задача трекера: CODP-10.

## Контракт

| Запрос | Ответ |
| --- | --- |
| `POST /api/analyses` `{"url": "..."}`, только JSON | 202 `{"owner","name"}`; 400 `INVALID_LINK`; 429 `BUSY` (problem+json, поле `reason`) |
| `GET /api/analyses/{owner}/{name}/events` | 200 `text/event-stream` |
| `GET /api/cities/{owner}/{name}` | 200 сжатый город с `Content-Encoding: gzip`; 404 `NOT_FOUND` |

События потока:

| `event` | `data` |
| --- | --- |
| `progress` | `{"stage":"CHECKING"}`, при наличии `done` и `total` |
| `done` | `{"analyzedAt":"2026-12-30T10:00:00Z","stale":false}` |
| `failed` | `{"reason":"TOO_LARGE","limit":"EVENTS"}`, `limit` только у `TOO_LARGE` |

- `stage`: `CHECKING`, `DOWNLOADING`, `RESOLVING`, `ANALYZING`, `SAVING`
- `reason`: `INVALID_LINK`, `NOT_FOUND`, `EMPTY`, `NO_FILES`, `TOO_LARGE`, `TIMEOUT`, `UNAVAILABLE`, `BUSY`, `JOB_GONE`, `INTERNAL`
- `limit`: `SIZE`, `COMMITS`, `FILES`, `DEPTH`, `EVENTS`, `PATHS`, `PATHS_LENGTH`, `PATH_LENGTH`, `AUTHORS`, `CITY_SIZE`
- Заголовки города: `X-City-Name`, `X-City-Branch` (percent-encoding UTF-8), `X-City-Head`, `X-City-Analyzed-At`, `ETag`, `Cache-Control: no-cache`
- `/api/repositories/check`, `RepositoryInspector` и `CloningInspector` удаляются

## Бэкенд

- `domain`: этапы, состояние задания, интерфейс заданий и наблюдения за ними
- `analysis`: задания в памяти на корутинах, сверка головы отдельно от клонирования, этапы JGit; числа из раздела «События» спецификации задаются настройками `codeopolis.jobs`
- `api`: адреса и поток. На подписчика виртуальный поток: последнее состояние не чаще раза в 250 мс, итог сразу, комментарий раз в 15 секунд, всего 200 подписчиков
- `storage`: срок запросов к MongoDB 10 секунд; сбой вытеснения пишется в лог и не отменяет записанный город
- Контракт в `docs/api/openapi.yaml`, тест сверяет его адреса с приложением
- Тесты без сети: по разделу «Проверки» спецификации, плюс в городе нет адресов почты

## Фронтенд

- Главный экран: POST, затем `EventSource`; этап словами с числами, в конце «Город построен», для `stale` «Город построен по сохранённой копии: GitHub не отвечает»
- После `done` и `failed` поток закрывается. Закрыт окончательно или `JOB_GONE`: повторный POST, не больше трёх раз с паузой
- Тексты всех причин и пределов, смена ссылки и уход со страницы закрывают поток

## Не входит

Очередь и отмена (CODP-20), лимит запросов с адреса (CODP-27), экран репозиториев (CODP-15), 3D-сцена.
