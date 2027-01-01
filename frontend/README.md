<div align="center">

<img src="../docs/branding/codeopolis-mark.svg" width="64" height="64" alt="Логотип Codeopolis">

<h1>Codeopolis Web</h1>

<p><b>Лендинг, приложение с городом и галерея компонентов</b></p>

<p>
  <img src="https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Tailwind_CSS-0E7490?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS">
  <img src="https://img.shields.io/badge/Three.js-000000?style=for-the-badge&logo=threedotjs&logoColor=white" alt="Three.js">
  <img src="https://img.shields.io/badge/Vite%2B-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite+">
</p>

</div>

---

## О проекте

Интерфейс Codeopolis на Untitled UI, палитра задана в `src/styles/tokens.css`.

- `/` — главный экран: разбор репозитория по ссылке с показом этапов
- `/app/{owner}/{name}` — 3D-город разобранного репозитория
- `/dev/gallery` — токены и компоненты, только в разработке
- `/dev/measure` — замер нагрузки города на устройстве, только в разработке

## Запуск

Нужны Node.js 24 и pnpm 12. Команды выполняются из `frontend/`.

```bash
# установить зависимости
pnpm install
```

```bash
# запустить dev-сервер
pnpm dev
```

```bash
# проверить формат, линт и типы
pnpm check
```

```bash
# запустить тесты
pnpm test
```

```bash
# собрать
pnpm build
```

```bash
# убедиться, что галереи нет в сборке, а three не грузится на главной
pnpm verify:no-gallery
```

Запуск успешен, когда открывается <http://localhost:5200>.
