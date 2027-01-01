<div align="center">

<img src="docs/branding/codeopolis-mark.svg" width="64" height="64" alt="Логотип Codeopolis">

<h1>Codeopolis</h1>

<p><b>Git-репозиторий как 3D-город, который растёт вместе с историей</b></p>

<p>
  <img src="https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Tailwind_CSS-0E7490?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS">
  <img src="https://img.shields.io/badge/Three.js-000000?style=for-the-badge&logo=threedotjs&logoColor=white" alt="Three.js">
  <img src="https://img.shields.io/badge/Vite%2B-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite+">
  <img src="https://img.shields.io/badge/Kotlin-7F52FF?style=for-the-badge&logo=kotlin&logoColor=white" alt="Kotlin">
  <img src="https://img.shields.io/badge/Spring_Boot-4E8A2B?style=for-the-badge&logo=springboot&logoColor=white" alt="Spring Boot">
  <img src="https://img.shields.io/badge/MongoDB-3F7E3A?style=for-the-badge&logo=mongodb&logoColor=white" alt="MongoDB">
  <img src="https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker">
</p>

</div>

---

## О проекте

Codeopolis помогает увидеть форму проекта, которую не показывает список коммитов: вы вставляете ссылку на публичный репозиторий GitHub и видите его городом, по которому можно пройтись.

Сейчас по ссылке строится город и открывается по своему адресу `/app/{owner}/{name}`:

- Папки становятся районами, файлы — зданиями, у обычного кода этажи растут с числом строк
- README, тесты, документы и картинки получают свои здания: капитолий, стадион, библиотеку, торговый центр
- У недавно изменённых файлов ярко горит свет, на месте удалённых остаётся газон
- Город можно вращать, двигать и приближать мышью, тачпадом, пальцами, клавишами и кнопками
- Есть светлая и тёмная тема

Запланирована перемотка истории: коммиты станут стройкой, удалённые файлы пойдут под снос, а здания останутся на своих местах.

## Архитектура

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

## Запуск

Нужен Docker. Команды выполняются в корне проекта.

Перед первым запуском скопируйте `.env.example` в `.env` и задайте `MONGO_PASSWORD`: без него `docker compose` не запустится.

```bash
# создать .env из образца, пароль впишите в MONGO_PASSWORD
cp -n .env.example .env
```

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
# запустить бэкенд на порту 8090, вместо <пароль> значение MONGO_PASSWORD
cd backend && MONGODB_URI='mongodb://codeopolis:<пароль>@localhost:27017/codeopolis?authSource=admin' ./gradlew bootRun
```

```bash
# запустить фронтенд на порту 5200
cd frontend && pnpm install && pnpm dev
```

Запуск успешен, когда открывается <http://localhost:8088> (в разработке <http://localhost:5200>).

### Переход со старого тома

Том, созданный до появления пароля, не содержит пользователя базы: `mongo` остаётся в состоянии `unhealthy`, и `api` не стартует. В базе лежат только разобранные города, их можно получить заново, поэтому том проще удалить. Заодно уберите из своего `.env` прежнюю строку `MONGODB_URI`, иначе бэкенд пойдёт в базу без пароля.

```bash
# удалить контейнеры и том с базой, сохранённые города пропадут
docker compose down -v
```
