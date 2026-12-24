<h1 align="center">Дизайн</h1>

Стиль «Игрушка»: светлый тёплый город и мягкие объёмные элементы. Значения взяты из мока и уточняются на живом интерфейсе.

<h2 align="center">Палитра</h2>

<table align="center">
  <thead>
    <tr><th align="center" valign="middle">Роль</th><th align="center" valign="middle">Светлая тема</th><th align="center" valign="middle">Тёмная тема</th></tr>
  </thead>
  <tbody>
    <tr><td align="center" valign="middle">Фон</td><td align="center" valign="middle"><code>#fbf4ea</code></td><td align="center" valign="middle"><code>#201b30</code></td></tr>
    <tr><td align="center" valign="middle">Карточка</td><td align="center" valign="middle"><code>#ffffff</code></td><td align="center" valign="middle"><code>#2b2541</code></td></tr>
    <tr><td align="center" valign="middle">Углубление</td><td align="center" valign="middle"><code>#f5ecde</code></td><td align="center" valign="middle"><code>#251f38</code></td></tr>
    <tr><td align="center" valign="middle">Текст</td><td align="center" valign="middle"><code>#322a48</code></td><td align="center" valign="middle"><code>#f7f0e5</code></td></tr>
    <tr><td align="center" valign="middle">Приглушённый текст</td><td align="center" valign="middle"><code>#665d7a</code></td><td align="center" valign="middle"><code>#beb5d4</code></td></tr>
    <tr><td align="center" valign="middle">Линия</td><td align="center" valign="middle"><code>#e6d9c4</code></td><td align="center" valign="middle"><code>#453d65</code></td></tr>
    <tr><td align="center" valign="middle">Акцент</td><td align="center" valign="middle"><code>#ff7a66</code></td><td align="center" valign="middle"><code>#ff7a66</code></td></tr>
    <tr><td align="center" valign="middle">Акцент под курсором</td><td align="center" valign="middle"><code>#f76a55</code></td><td align="center" valign="middle"><code>#f76a55</code></td></tr>
    <tr><td align="center" valign="middle">Акцент для текста и фокуса</td><td align="center" valign="middle"><code>#a83826</code></td><td align="center" valign="middle"><code>#ff9c8c</code></td></tr>
    <tr><td align="center" valign="middle">Текст на акценте</td><td align="center" valign="middle"><code>#2e1210</code></td><td align="center" valign="middle"><code>#2e1210</code></td></tr>
    <tr><td align="center" valign="middle">Земля района</td><td align="center" valign="middle"><code>#dfedc4</code></td><td align="center" valign="middle"><code>#33493a</code></td></tr>
  </tbody>
</table>

<h2 align="center">Шрифты и формы</h2>

- Заголовки: Nunito 900. Остальной текст: Inter.
- Элементы объёмные: обводка 2 px и нижняя грань 4 px, нажатая кнопка опускается.
- Радиусы: 14 px у кнопок, 18 px у карточек и полей.
- Грань: `#d8c8ac` в светлой теме, `#171327` в тёмной, под акцентной кнопкой `#c94d3b`.
- Элементы интерфейса строятся на Untitled UI с этими токенами.

<h2 align="center">Логотип и иконки</h2>

- Знак: три изометрических кубика в коралловых тонах, `docs/branding/codeopolis-mark.svg`.
- Иконки из `@untitledui/icons`. Отдельно стоящая иконка лежит на кнопке-кубике: акцентная плитка с нижней гранью, цвет иконки `#2e1210`.

<h2 align="center">Город</h2>

Изометрия, здания домиками с двускатными крышами, цвет стен по району, окна светятся у недавно изменённых файлов. Здание не меняет место при перемотке истории.

<h2 align="center">Лендинг</h2>

Рассказ по прокрутке: город закреплён на экране и растёт, пока сменяются шаги «первые коммиты, рост, стройка, сегодня».

<h2 align="center">Сбои</h2>

Экран сбоя занимает всё окно: картинка, что случилось и кнопка с выходом. На «нет страницы» нарисован пустой участок, на остальных сбоях значок на кнопке-кубике. Скелетов нет: город появляется целиком
