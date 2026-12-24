<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/branding/codeopolis-mark-paper.svg">
  <img src="docs/branding/codeopolis-mark-ink.svg" width="64" height="64" alt="Логотип Codeopolis">
</picture>

# Codeopolis

**Git-репозиторий как 3D-город, который растёт вместе с историей**

![React 19.3.1](https://img.shields.io/badge/React-19.3.1-087EA4?style=for-the-badge&logo=react&logoColor=white)
![TypeScript 7.1.2](https://img.shields.io/badge/TypeScript-7.1.2-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Tailwind CSS 4.3.5](https://img.shields.io/badge/Tailwind_CSS-4.3.5-0E7490?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Vite+ 1.11.1](https://img.shields.io/badge/Vite%2B-1.11.1-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Kotlin 2.4.21](https://img.shields.io/badge/Kotlin-2.4.21-7F52FF?style=for-the-badge&logo=kotlin&logoColor=white)
![Spring Boot 4.2.1](https://img.shields.io/badge/Spring_Boot-4.2.1-4E8A2B?style=for-the-badge&logo=springboot&logoColor=white)
![MongoDB 8.0](https://img.shields.io/badge/MongoDB-8.0-3F7E3A?style=for-the-badge&logo=mongodb&logoColor=white)
![Docker Compose](https://img.shields.io/badge/Docker_Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white)

</div>

---

<div align="center">

## О проекте

</div>

Список коммитов не показывает форму проекта. Codeopolis превращает публичный репозиторий GitHub в город, по которому видно, где идёт стройка, какие районы выросли и что снесли.

<table align="center">
  <thead>
    <tr><th align="center" valign="middle">В коде</th><th align="center" valign="middle">В городе</th></tr>
  </thead>
  <tbody>
    <tr><td align="center" valign="middle">Репозиторий</td><td align="center" valign="middle">Город</td></tr>
    <tr><td align="center" valign="middle">Папка, модуль</td><td align="center" valign="middle">Район</td></tr>
    <tr><td align="center" valign="middle">Файл</td><td align="center" valign="middle">Здание, высота по числу строк</td></tr>
    <tr><td align="center" valign="middle">Коммиты</td><td align="center" valign="middle">Стройка</td></tr>
    <tr><td align="center" valign="middle">Удаление файла</td><td align="center" valign="middle">Снос</td></tr>
  </tbody>
</table>

> [!NOTE]
> Сейчас готов каркас: заглушки страниц, бэкенд с проверкой состояния и подключение к MongoDB. Разбора истории и города пока нет.

<div align="center">

## Архитектура

</div>

```mermaid
flowchart LR
    subgraph Client["Браузер"]
        UI["Лендинг и город<br/>(React)"]
    end
    subgraph Web["web"]
        Nginx["nginx"]
    end
    subgraph Api["api (Kotlin, Spring Boot)"]
        Rest["api"] --> Domain["domain"]
        Analysis["analysis"] --> Domain
    end
    DB[("MongoDB")]
    UI --> Nginx -->|"/api"| Rest
    Api --> DB
```

Границы частей и поток данных описаны в `docs/architecture.md`, вид интерфейса в `docs/design.md`.

<div align="center">

## Быстрый старт

</div>

Нужен Docker. Команда выполняется из корня репозитория:

```bash
# Собрать и поднять web, api и MongoDB
docker compose up --build
```

Приложение откроется на <http://localhost:8088>.

<div align="center">

## Разработка

</div>

Нужны Node.js 24, pnpm 12, Java 25 и Docker. Каждая команда запускается из корня, для бэкенда и фронтенда нужны отдельные терминалы.

```bash
# Поднять только базу
docker compose up -d mongo
```

```bash
# Запустить бэкенд на порту 8090
cd backend && MONGODB_URI=mongodb://localhost:27017/codeopolis ./gradlew bootRun
```

```bash
# Запустить фронтенд на http://localhost:5200
cd frontend && pnpm install && pnpm dev
```
