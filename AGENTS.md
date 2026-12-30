# Codeopolis: правила проекта

Git-репозиторий как 3D-город. Обзор в [README.md](README.md), устройство в [docs/architecture.md](docs/architecture.md), вид в [docs/design.md](docs/design.md). Правила частей: [frontend/AGENTS.md](frontend/AGENTS.md) и [backend/AGENTS.md](backend/AGENTS.md); прочитайте правила той части, которую меняете.

## Жёсткие правила

- Стек зафиксирован. Новая библиотека, замена инструмента или свой аналог готового блока только после согласия владельца.
- Перед кодом с API библиотеки проверяйте актуальную документацию (Context7), а не память.
- Проверки не ослабляются: не выключать правила, не пропускать тесты, не подгонять ожидания под баг.
- Секреты не попадают в репозиторий, образ и логи. Email авторов коммитов не показываются.
- Имена на английском, комментарии на русском и только о причинах, без эмодзи.

## Скиллы

| Когда | Скилл |
| --- | --- |
| Новая функция или заметное изменение | `superpowers:brainstorming`, затем `superpowers:writing-plans` |
| Ошибка или падающий тест | `superpowers:systematic-debugging` |
| Логика с инвариантами | `superpowers:test-driven-development` |
| Распределение работы, приёмка | `project-lead` |
| Изменение API между частями | `api-contract-sync` |
| Docker и Compose | `docker-patterns` |
| Документация | `project-documentation` |
| Перед коммитом и сдачей | `superpowers:verification-before-completion`, `delivery-gate` |
| Описание PR | `pr-write` |

Если скилла в окружении нет, действуют правила этого файла.

## Команды

| Где | Проверка |
| --- | --- |
| `frontend/` | `pnpm check && pnpm test && pnpm build && pnpm verify:no-gallery` |
| `backend/` | `./gradlew build` (нужен Docker для MongoDB в тестах) |
| корень | `docker compose config -q` (нужен `MONGO_PASSWORD` в `.env` или окружении) |

Порты разработки: фронтенд 5200, бэкенд 8090.

## Ветки

- `main` меняется только через PR из `dev`.
- Внешние участники присылают PR из fork в `dev`, порядок в [CONTRIBUTING.md](CONTRIBUTING.md). Правило о локальных ветках ниже касается веток мейнтейнера.
- Работа идёт в ветках `type/описание` от `dev`. Эти ветки только локальные: на GitHub лежат лишь `main` и `dev`.
- Готовая ветка переносится на свежий `origin/dev`, проходит проверки и вливается в локальный `dev` через `git merge --ff-only`. Push `dev` только по слову владельца, PR из рабочих веток не открываются.
- План и задачи ведутся в Notion.
