# Codeopolis: правила проекта

Git-репозиторий как 3D-город. Обзор в [README.md](README.md), устройство в [docs/architecture.md](docs/architecture.md), вид в [docs/design.md](docs/design.md).

## Команды

| Где | Проверка |
| --- | --- |
| `frontend/` | `pnpm check && pnpm test && pnpm build && pnpm verify:no-gallery` |
| `backend/` | `./gradlew build` (нужен Docker для MongoDB в тестах) |
| корень | `docker compose config -q` |

Порты разработки: фронтенд 5200, бэкенд 8090.

## Ветки

- `main` меняется только через PR из `dev`.
- Работа идёт в ветках `type/описание` от `dev`.

## Код

- Имена на английском, комментарии на русском и только о причинах.
- TypeScript без `any`. Цвета только из токенов темы.
- Компоненты берутся из Untitled UI; своё пишется, когда нужного там нет.
- Dev-галерея `/dev/gallery` не попадает в сборку.
- `domain` не зависит от `api`, `analysis` и Spring Data.
