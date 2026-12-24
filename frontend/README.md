<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../docs/branding/codeopolis-mark-paper.svg">
  <img src="../docs/branding/codeopolis-mark-ink.svg" width="64" height="64" alt="Логотип Codeopolis">
</picture>

# Codeopolis Web

**Лендинг, приложение с городом и галерея компонентов**

![React 19.3.1](https://img.shields.io/badge/React-19.3.1-087EA4?style=for-the-badge&logo=react&logoColor=white)
![TypeScript 7.1.2](https://img.shields.io/badge/TypeScript-7.1.2-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Tailwind CSS 4.3.5](https://img.shields.io/badge/Tailwind_CSS-4.3.5-0E7490?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Vite+ 1.11.1](https://img.shields.io/badge/Vite%2B-1.11.1-646CFF?style=for-the-badge&logo=vite&logoColor=white)

</div>

---

<div align="center">

## Что внутри

</div>

<table align="center">
  <thead>
    <tr><th align="center" valign="middle">Адрес</th><th align="center" valign="middle">Что открывается</th></tr>
  </thead>
  <tbody>
    <tr><td align="center" valign="middle"><code>/</code></td><td align="center" valign="middle">Лендинг</td></tr>
    <tr><td align="center" valign="middle"><code>/app</code></td><td align="center" valign="middle">Приложение с городом</td></tr>
    <tr><td align="center" valign="middle"><code>/dev/gallery</code></td><td align="center" valign="middle">Токены и компоненты, только в разработке</td></tr>
  </tbody>
</table>

Элементы интерфейса берутся из Untitled UI, палитра задана в `src/styles/tokens.css`.

<div align="center">

## Команды

</div>

Нужны Node.js 24 и pnpm 12, команды выполняются из `frontend/`.

```bash
# Установить зависимости и запустить на http://localhost:5200
pnpm install && pnpm dev
```

```bash
# Проверить формат, линт и типы, затем тесты
pnpm check && pnpm test
```

```bash
# Собрать и убедиться, что галерея не попала в сборку
pnpm build && pnpm verify:no-gallery
```
