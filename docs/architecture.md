<h1 align="center">Архитектура</h1>

Модульный монолит и один фронтенд в одном репозитории. Отдельные сервисы и монорепо-инструменты не нужны, пока приложение одно и разбирает репозитории одним процессом.

## Части

<table align="center">
  <thead>
    <tr><th align="center" valign="middle">Папка</th><th align="center" valign="middle">Содержимое</th></tr>
  </thead>
  <tbody>
    <tr><td align="center" valign="middle"><code>frontend/</code></td><td align="center" valign="middle">React: лендинг, приложение с городом, dev-галерея</td></tr>
    <tr><td align="center" valign="middle"><code>backend/</code></td><td align="center" valign="middle">Kotlin, Spring Boot: разбор истории и API</td></tr>
    <tr><td align="center" valign="middle"><code>docs/</code></td><td align="center" valign="middle">Решения и описание</td></tr>
  </tbody>
</table>

## Бэкенд

<table align="center">
  <thead>
    <tr><th align="center" valign="middle">Пакет</th><th align="center" valign="middle">Отвечает за</th><th align="center" valign="middle">Зависит от</th></tr>
  </thead>
  <tbody>
    <tr><td align="center" valign="middle"><code>domain</code></td><td align="center" valign="middle">Модель города и истории, правила</td><td align="center" valign="middle">Ни от чего из проекта</td></tr>
    <tr><td align="center" valign="middle"><code>analysis</code></td><td align="center" valign="middle">Получение репозитория и разбор истории</td><td align="center" valign="middle"><code>domain</code></td></tr>
    <tr><td align="center" valign="middle"><code>storage</code></td><td align="center" valign="middle">Хранение городов в MongoDB</td><td align="center" valign="middle"><code>domain</code></td></tr>
    <tr><td align="center" valign="middle"><code>api</code></td><td align="center" valign="middle">HTTP и поток прогресса</td><td align="center" valign="middle"><code>domain</code></td></tr>
  </tbody>
</table>

Тест ArchUnit проверяет, что `domain` не зависит от `api`, `analysis` и Spring Data, а `storage` видит только `domain`. Источник файлов скрыт за интерфейсом, чтобы позже добавить локальную папку.

## Поток данных

Так будет работать MVP. Пока готовы получение репозитория и его проверка из интерфейса (`POST /api/repositories/check` отвечает веткой и числом коммитов): ссылка на github.com, клон без рабочей копии и отказ сверх лимитов. Все соединения JGit идут через проверку адреса, объёма и срока, лимиты заданы в `codeopolis.clone`.

Разбор истории тоже готов, но к API ещё не подключён: `RepositoryAnalyzer` читает клон через `GitFileSource`, собирает город в `HistoryBuilder` и отвечает городом или отказом с причиной. Текст исключений в причину и лог не попадает. Пределы и срок разбора заданы в `codeopolis.analysis`.

Хранение готово и тоже не подключено: `MongoCityStore` держит по одному сжатому документу на репозиторий в коллекции `cities`, пределы заданы в `codeopolis.storage`.

1. Пользователь отправляет ссылку на публичный репозиторий GitHub.
2. Бэкенд разбирает историю и сообщает прогресс по SSE.
3. Разобранный город сохраняется в MongoDB одним сжатым документом.
4. Фронтенд строит город и перематывает его по истории.

Места зданий считаются по всем файлам за всю историю, поэтому здания не переезжают.

## Что не попадает в репозиторий

Строки подключения и другие секреты берутся из окружения, образец переменных лежит в `.env.example`. Email авторов коммитов не отдаются в ответах API и не показываются.
