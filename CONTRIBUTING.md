<h1 align="center">Как участвовать</h1>

<p align="center">
  <img src="https://img.shields.io/badge/Kotlin-7F52FF?style=for-the-badge&logo=kotlin&logoColor=white" alt="Kotlin">
  <img src="https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React">
  <img src="https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker">
  <img src="https://img.shields.io/badge/GitHub-181717?style=for-the-badge&logo=github&logoColor=white" alt="GitHub">
</p>

Помощь принимается: ошибки, идеи и исправления. Участие регулируется [кодексом поведения](CODE_OF_CONDUCT.md). Об уязвимостях не пишите в issue, порядок описан в [SECURITY.md](SECURITY.md).

<h2 align="center">До начала работы</h2>

- Мелкую правку и очевидное исправление можно сразу присылать PR.
- Остальные ошибки и идеи сначала заведите как issue.
- Крупное изменение, новую библиотеку или замену инструмента согласуйте в issue до кода: стек зафиксирован.

<h2 align="center">Подготовка</h2>

Нужны Docker, Node.js 24, pnpm 12 и Java 25. Как запустить проект, написано в [README](README.md).

Сделайте fork и заведите ветку от `dev`. Ветка `main` обновляется только из `dev`.

```bash
# получить свой fork и перейти в него
git clone https://github.com/<ваш-логин>/web.Codeopolis.git && cd web.Codeopolis
```

```bash
# добавить основной репозиторий и завести ветку от свежей dev
git remote add upstream https://github.com/S-NOWNUM-B/web.Codeopolis.git && git fetch upstream && git switch -c fix/short-name upstream/dev
```

<h2 align="center">Правила кода</h2>

- Имена на английском, комментарии на русском и только о причинах.
- Фронтенд строится на бесплатных компонентах Untitled UI, цвета берутся из токенов: [правила фронтенда](frontend/AGENTS.md). Платные компоненты (PRO) добавлять нельзя, их лицензия запрещает публикацию.
- Бэкенд соблюдает слои: `domain` не зависит от остальных пакетов ([правила бэкенда](backend/AGENTS.md)).
- Секреты, `.env` и чужие персональные данные в репозиторий не попадают.

<h2 align="center">Проверки</h2>

Запустите проверки той части, которую меняли. CI повторяет проверки фронтенда и бэкенда; конфигурацию Compose он не проверяет.

```bash
# фронтенд, из frontend/: формат, линт, типы, тесты и сборка
pnpm install && pnpm check && pnpm test && pnpm build && pnpm verify:no-gallery
```

```bash
# бэкенд, из backend/: сборка, линт и тесты; нужен запущенный Docker
./gradlew build
```

```bash
# конфигурация Compose, из корня проекта
docker compose config -q
```

Успех: каждая команда завершается без ошибок. Исправление ошибки приходит с тестом, который без него падает. Проверки не отключаются и тесты не пропускаются.

<h2 align="center">Коммиты</h2>

Формат `type(scope): описание`, тип и область на английском, описание по-русски или по-английски. Один коммит, один смысл. Подпись `Co-Authored-By` от ИИ-инструментов не добавляется.

```text
fix(clone): вернул отказ по таймауту, чтобы медленный репозиторий не занимал место в очереди

- backend/src/main/kotlin/io/github/snownumb/codeopolis/analysis/RepositoryCloner.kt: прерывает клонирование по сроку
```

<h2 align="center">Pull request</h2>

1. Перенесите ветку на свежую `dev` и отправьте в свой fork.
2. Откройте PR и **выберите базой `dev`**: GitHub по умолчанию подставит `main`.
3. Опишите, зачем изменение, что сделано и как проверить. Для изменений интерфейса приложите снимки в светлой и тёмной теме.
4. Дождитесь проверок `frontend`, `backend` и `secrets`. Первый запуск у нового участника одобряет мейнтейнер.

```bash
# взять свежую dev и перенести на неё свою ветку
git fetch upstream && git rebase upstream/dev
```

```bash
# отправить ветку в свой fork
git push -u origin HEAD
```

Если перенос остановился на конфликте: исправьте файлы, выполните `git add <файл>` и `git rebase --continue`. Вернуть всё как было: `git rebase --abort`. Уже отправленная ветка после повторного переноса обновляется с флагом `--force-with-lease`.

PR вливает мейнтейнер.

<h2 align="center">Права на ваш вклад</h2>

Присылая изменение, вы подтверждаете, что вправе его передать, и соглашаетесь на лицензию [MIT](LICENSE). Чужой код указывайте вместе с источником и лицензией в [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
