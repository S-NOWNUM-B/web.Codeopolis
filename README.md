<div align="center">

<img src="docs/branding/codeopolis-mark.svg" width="64" height="64" alt="Логотип Codeopolis">

<h1>Codeopolis</h1>

<p><b>Git-репозиторий как 3D-город, который растёт вместе с историей</b></p>

<p>
  <img src="https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Tailwind_CSS-0E7490?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS">
  <img src="https://img.shields.io/badge/Vite%2B-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite+">
  <img src="https://img.shields.io/badge/Kotlin-7F52FF?style=for-the-badge&logo=kotlin&logoColor=white" alt="Kotlin">
  <img src="https://img.shields.io/badge/Spring_Boot-4E8A2B?style=for-the-badge&logo=springboot&logoColor=white" alt="Spring Boot">
  <img src="https://img.shields.io/badge/MongoDB-3F7E3A?style=for-the-badge&logo=mongodb&logoColor=white" alt="MongoDB">
  <img src="https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker">
</p>

</div>

---

<h2 align="center">О проекте</h2>

Codeopolis помогает увидеть форму проекта, которую не показывает список коммитов: вы вставляете ссылку на публичный репозиторий GitHub и перематываете, как он строился.

Сейчас на главной странице можно проверить ссылку: сервис клонирует репозиторий под лимитами и называет ветку и число коммитов. Разбор истории в город написан, но к интерфейсу ещё не подключён.

Запланировано:

- Репозиторий становится городом, папки — районами, файлы — зданиями
- Высота здания показывает число строк
- Коммиты перематываются как стройка, удалённые файлы идут под снос
- Здания не переезжают при перемотке
- Светлая и тёмная тема

<h2 align="center">Архитектура</h2>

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

<h2 align="center">Запуск</h2>

Нужен Docker. Команды выполняются в корне проекта.

```bash
# собрать и поднять web, api и MongoDB
docker compose up --build
```

Для разработки нужны ещё Node.js 24, pnpm 12 и Java 25. Бэкенд и фронтенд запускаются в отдельных терминалах.

```bash
# поднять только базу
docker compose up -d mongo
```

```bash
# запустить бэкенд на порту 8090
cd backend && MONGODB_URI=mongodb://localhost:27017/codeopolis ./gradlew bootRun
```

```bash
# запустить фронтенд на порту 5200
cd frontend && pnpm install && pnpm dev
```

Запуск успешен, когда открывается <http://localhost:8088> (в разработке <http://localhost:5200>).
