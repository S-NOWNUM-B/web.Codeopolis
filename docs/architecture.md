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
    <tr><td align="center" valign="middle"><code>analysis</code></td><td align="center" valign="middle">Получение репозитория, разбор истории и задания</td><td align="center" valign="middle"><code>domain</code></td></tr>
    <tr><td align="center" valign="middle"><code>storage</code></td><td align="center" valign="middle">Хранение городов в MongoDB</td><td align="center" valign="middle"><code>domain</code></td></tr>
    <tr><td align="center" valign="middle"><code>api</code></td><td align="center" valign="middle">HTTP и поток прогресса</td><td align="center" valign="middle"><code>domain</code></td></tr>
  </tbody>
</table>

Тест ArchUnit проверяет, что `domain` не зависит от `api`, `analysis` и Spring Data, а `storage` видит только `domain`. Источник файлов скрыт за интерфейсом, чтобы позже добавить локальную папку.

## Раскладка города

Раскладка лежит в `frontend/src/city/` и не зависит от `three`, React и DOM. `planCity(city, name)` превращает ответ `GET /api/cities/{owner}/{name}` в план города, `stateAt(building, step)` даёт состояние здания на шаге. План от шага не зависит, а случайность берётся только из имён репозитория, районов и файлов.

<table align="center">
  <thead>
    <tr><th align="center" valign="middle">Файл</th><th align="center" valign="middle">Отвечает за</th></tr>
  </thead>
  <tbody>
    <tr><td align="center" valign="middle"><code>history.ts</code></td><td align="center" valign="middle">Типы ответа, записи файлов по всей истории, состояние здания на шаге</td></tr>
    <tr><td align="center" valign="middle"><code>kinds.ts</code></td><td align="center" valign="middle">Вид файла по пути</td></tr>
    <tr><td align="center" valign="middle"><code>districts.ts</code></td><td align="center" valign="middle">Районы по папкам и их подписи</td></tr>
    <tr><td align="center" valign="middle"><code>footprints.ts</code></td><td align="center" valign="middle">Крупные здания и стороны участков</td></tr>
    <tr><td align="center" valign="middle"><code>layout/</code></td><td align="center" valign="middle">Кварталы, дороги, парки и прямоугольники домов</td></tr>
    <tr><td align="center" valign="middle"><code>planCity.ts</code></td><td align="center" valign="middle">Единственный вход: собирает план из этих шагов</td></tr>
  </tbody>
</table>

## Сцена города

Страница `/app/{owner}/{name}` (`frontend/src/pages/CityPage.tsx`) грузится отдельным куском: `three` не попадает на главную, это проверяет `pnpm verify:no-gallery`. Тяжёлые расчёты идут в воркере, страница только рисует.

```mermaid
flowchart LR
    subgraph Worker["воркер"]
        Fetch["ответ API"] --> Plan["planCity"] --> Build["buildScene"]
    end
    subgraph Page["страница"]
        Canvas["холст"]
    end
    Build -->|"план и массивы"| Canvas
    Canvas -->|"номер клетки"| Build
    Build -->|"окна клетки"| Canvas
```

<table align="center">
  <thead>
    <tr><th align="center" valign="middle">Где</th><th align="center" valign="middle">Отвечает за</th></tr>
  </thead>
  <tbody>
    <tr><td align="center" valign="middle"><code>src/api/cities.ts</code></td><td align="center" valign="middle">Соединение с воркером, виды ошибок, запрос города</td></tr>
    <tr><td align="center" valign="middle"><code>src/city/scene/</code></td><td align="center" valign="middle">Воркер и сборка массивов: формы зданий, земля, деревья, клетки окон</td></tr>
    <tr><td align="center" valign="middle"><code>src/components/city/scene/</code></td><td align="center" valign="middle">Холст, сетки, подписи, выбор дома, камера и управление</td></tr>
    <tr><td align="center" valign="middle"><code>src/components/city/</code></td><td align="center" valign="middle">Легенда, подсказка и состояния страницы</td></tr>
  </tbody>
</table>

Чтобы не греть машину посетителя:

- Одинаковые детали всех домов рисуются одним вызовом (`InstancedMesh`). Бюджет: до 100 вызовов на кадр и до 45 МБ данных о деталях при любом репозитории
- Кадры рисуются только по изменению: в покое видеокарта свободна. Тени считаются один раз
- Город больше 5 000 домов или 500 000 окон издали рисуется без окон, мелочей и деревьев, а вблизи окна догружаются клетками вокруг точки взгляда
- В массивах лежат роли цветов, а не цвета, поэтому смена темы ничего не пересобирает

Нагрузку показывает страница `/dev/measure`, числа записаны в [спецификации сцены](superpowers/specs/2026-12-31-city-scene-design.md#замер-31122026).

## Поток данных

Адреса описаны в [openapi.yaml](api/openapi.yaml). Ход такой:

- Частоту запросов и число соединений с одного адреса ограничивает nginx и отвечает `429`, а на потоке событий присылает `failed` с `BUSY`. Идущих сверок на адрес не больше `codeopolis.jobs.checking-per-client`, идущих разборов на адрес не больше `codeopolis.jobs.per-client`: адрес api берёт из `X-Forwarded-For` только от прокси из частной сети. Заголовки безопасности заданы в `frontend/security-headers.conf`
- Пределы рассчитаны на прямое подключение к nginx. Перед публикацией за TLS-прокси или балансировщиком (CODP-21) нужно задать `set_real_ip_from` и `real_ip_header`, для IPv6 считать по подсети `/64`, а порт api не открывать: заголовку `X-Forwarded-For` он верит от любого соседа из частной сети
- `POST /api/analyses` создаёт задание или присоединяет к идущему по тому же репозиторию. Задания живут в памяти на корутинах (`AnalysisJobRunner`), настройки в `codeopolis.jobs`
- Задание сверяет голову основной ветки по списку ссылок. Совпавший сохранённый город отдаётся без скачивания, при молчащем GitHub отдаётся несверенная копия, по ответу 401 или 404 копия стирается
- Иначе оно занимает место разбора, клонирует репозиторий без рабочей копии с отказом сверх лимитов (`codeopolis.clone`), разбирает историю (`codeopolis.analysis`) и записывает город (`codeopolis.storage`). Все соединения JGit идут через проверку адреса, объёма и срока. Текст исключений в причину и лог не попадает
- `GET /api/analyses/{owner}/{name}/events` отдаёт этап и итог по SSE, `GET /api/cities/{owner}/{name}` отдаёт сохранённый город: разом читается и отдаётся не больше `codeopolis.cities.sending`, остальные ждут, а в nginx перед этим адресом включён буфер

1. Пользователь отправляет ссылку на публичный репозиторий GitHub.
2. Бэкенд разбирает историю и сообщает прогресс по SSE.
3. Разобранный город сохраняется в MongoDB одним сжатым документом.
4. Фронтенд строит город на последнем шаге истории. Перемотка появится в CODP-13.

Места зданий считаются по всем файлам за всю историю, поэтому здания не переезжают.

## Что не попадает в репозиторий

Строки подключения и другие секреты берутся из окружения, образец переменных лежит в `.env.example`. Email авторов коммитов не отдаются в ответах API и не показываются.
