<div align="center">

<img src="../docs/branding/codeopolis-mark.svg" width="64" height="64" alt="Логотип Codeopolis">

<h1>Codeopolis API</h1>

<p><b>Разбор истории репозитория и API для города</b></p>

<p>
  <img src="https://img.shields.io/badge/Kotlin-7F52FF?style=for-the-badge&logo=kotlin&logoColor=white" alt="Kotlin">
  <img src="https://img.shields.io/badge/Spring_Boot-4E8A2B?style=for-the-badge&logo=springboot&logoColor=white" alt="Spring Boot">
  <img src="https://img.shields.io/badge/Java-B45309?style=for-the-badge&logo=openjdk&logoColor=white" alt="Java">
  <img src="https://img.shields.io/badge/MongoDB-3F7E3A?style=for-the-badge&logo=mongodb&logoColor=white" alt="MongoDB">
</p>

</div>

---

## О проекте

Бэкенд Codeopolis разбирает историю репозитория и отдаёт данные для города.

Сейчас работают проверка состояния и проверка ссылки `POST /api/repositories/check`: сервис клонирует репозиторий под лимитами и называет ветку и число коммитов. Разбор истории и хранение городов написаны, но в API ещё не выведены. Пакеты:

- `domain` — модель города и истории
- `analysis` — получение репозитория и разбор
- `storage` — хранение городов в MongoDB
- `api` — HTTP

## Запуск

Нужны Java 25 и запущенный Docker. Команды выполняются из `backend/`.

```bash
# собрать, проверить линт и прогнать тесты
./gradlew build
```

```bash
# поднять базу
docker compose up -d mongo
```

```bash
# запустить на порту 8090
MONGODB_URI=mongodb://localhost:27017/codeopolis ./gradlew bootRun
```

Запуск успешен, когда <http://localhost:8090/actuator/health> отвечает `UP`.
