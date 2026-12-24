# Codeopolis

Git-репозиторий как 3D-город, который растёт вместе с историей коммитов.

Вы вставляете ссылку на публичный репозиторий GitHub и перематываете, как он строился.

| В коде | В городе |
| --- | --- |
| Репозиторий | Город |
| Папка, модуль | Район |
| Файл | Здание, высота по числу строк |
| Коммиты | Стройка |
| Удаление файла | Снос |

## Статус

Готов каркас: фронтенд с заглушками страниц, бэкенд с проверкой состояния и MongoDB. Разбора истории и города пока нет.

Выбранный визуальный стиль описан в [docs/design.md](docs/design.md), устройство в [docs/architecture.md](docs/architecture.md).

## Запуск

Всё вместе, нужен Docker:

```bash
docker compose up --build
```

Приложение откроется на <http://localhost:8088>.

Для разработки нужны Node.js 24, pnpm, Java 25 и Docker:

```bash
docker compose up -d mongo
```

```bash
cd backend && MONGODB_URI=mongodb://localhost:27017/codeopolis ./gradlew bootRun
```

```bash
cd frontend && pnpm install && pnpm dev
```

## Стек

| Часть | Технологии |
| --- | --- |
| Фронтенд | React, TypeScript, Tailwind CSS 4, Untitled UI, three.js |
| Бэкенд | Kotlin, Spring Boot 4, JGit |
| Данные | MongoDB |
| Тулчейн | Node.js, pnpm, Vite+ |
| Запуск | Docker Compose |
