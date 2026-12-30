# План: хранение разобранного города

Спецификация: [../specs/2026-12-24-data-model-design.md](../specs/2026-12-24-data-model-design.md). Задача трекера: CODP-9.

## Ограничения

- Один документ коллекции `cities` на репозиторий, `_id` это `владелец/репозиторий` в нижнем регистре
- Город в `payload`: JSON массивами, сжатый gzip, не больше 15 МБ; сохранённых городов не больше 100
- `domain` не знает о Spring Data; новый пакет `storage` зависит только от `domain`
- Новых библиотек нет, тесты хранения идут на MongoDB из Testcontainers

## Задача 1. Интерфейс и формат

- `domain/CityStore.kt`: `StoredCity`, `CityStore` с `save`, `findCurrent`, `findReadable`, `delete`
- `Limit.CITY_SIZE`, `PARSER_VERSION`
- `storage/CityPayload.kt` вместо тестового `CityJson`
- Проверка: тест формы документа

## Задача 2. MongoDB

- `storage/MongoCityStore.kt`, `storage/StorageConfiguration.kt`, настройки `codeopolis.storage`
- Тесты: запись и чтение, замена, несовпавшие версии, отказ по размеру, вытеснение, удаление
- Отметка открытия ставится тем же запросом, что и чтение
- Вытесняется давнее всех открывавшийся; выборка берёт только ключ и дату

## Задача 3. Границы и описание

- ArchUnit: `storage` доступен только настройкой, сам видит только `domain`
- `docs/architecture.md`, `backend/README.md`

## Не входит

Сверка SHA с GitHub, задание разбора (CODP-30), отдача города (CODP-10).
