<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../docs/branding/codeopolis-mark-paper.svg">
  <img src="../docs/branding/codeopolis-mark-ink.svg" width="64" height="64" alt="Логотип Codeopolis">
</picture>

# Codeopolis API

**Разбор истории репозитория и API для города**

![Kotlin 2.4.21](https://img.shields.io/badge/Kotlin-2.4.21-7F52FF?style=for-the-badge&logo=kotlin&logoColor=white)
![Spring Boot 4.2.1](https://img.shields.io/badge/Spring_Boot-4.2.1-4E8A2B?style=for-the-badge&logo=springboot&logoColor=white)
![Java 25](https://img.shields.io/badge/Java-25-B45309?style=for-the-badge&logo=openjdk&logoColor=white)
![MongoDB 8.0](https://img.shields.io/badge/MongoDB-8.0-3F7E3A?style=for-the-badge&logo=mongodb&logoColor=white)

</div>

---

<div align="center">

## Что внутри

</div>

<table align="center">
  <thead>
    <tr><th align="center" valign="middle">Пакет</th><th align="center" valign="middle">Отвечает за</th></tr>
  </thead>
  <tbody>
    <tr><td align="center" valign="middle"><code>domain</code></td><td align="center" valign="middle">Модель города и истории</td></tr>
    <tr><td align="center" valign="middle"><code>analysis</code></td><td align="center" valign="middle">Получение репозитория и разбор</td></tr>
    <tr><td align="center" valign="middle"><code>api</code></td><td align="center" valign="middle">HTTP и поток прогресса</td></tr>
  </tbody>
</table>

Сейчас работает только проверка состояния `/actuator/health`.

<div align="center">

## Команды

</div>

Нужны Java 25 и запущенный Docker, команды выполняются из `backend/`.

```bash
# Собрать, проверить линт и прогнать тесты с MongoDB в контейнере
./gradlew build
```

```bash
# Запустить на порту 8090; база поднимается командой docker compose up -d mongo
MONGODB_URI=mongodb://localhost:27017/codeopolis ./gradlew bootRun
```
