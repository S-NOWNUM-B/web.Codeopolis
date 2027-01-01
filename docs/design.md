<h1 align="center">Дизайн</h1>

Стиль «Игрушка»: светлый тёплый город и мягкие объёмные элементы. Значения взяты из мока и уточняются на живом интерфейсе.

## Палитра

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

## Шрифты и формы

- Заголовки: Nunito 900. Остальной текст: Inter.
- Элементы объёмные: обводка 2 px и нижняя грань 4 px, нажатая кнопка опускается.
- Радиусы: 14 px у кнопок, 18 px у карточек и полей.
- Грань: `#d8c8ac` в светлой теме, `#171327` в тёмной, под акцентной кнопкой `#c94d3b`.
- Элементы интерфейса строятся на Untitled UI с этими токенами.

## Логотип и иконки

- Знак: три изометрических кубика в коралловых тонах, `docs/branding/codeopolis-mark.svg`.
- Иконки из `@untitledui/icons`. Отдельно стоящая иконка лежит на кнопке-кубике: акцентная плитка с нижней гранью, цвет иконки `#2e1210`.

## Город

Город виден в перспективе сверху и наискосок. Цвет стен берётся по району, у недавно изменённых файлов ярко светятся окна, мачты стадиона и витрины, в тёмной теме у остальных горят редкие окна, на месте удалённых файлов газон. Здание не меняет место при перемотке истории.

<table align="center">
  <thead>
    <tr><th align="center" valign="middle">Здание</th><th align="center" valign="middle">Что в нём</th><th align="center" valign="middle">Как выглядит</th></tr>
  </thead>
  <tbody>
    <tr><td align="center" valign="middle">Капитолий</td><td align="center" valign="middle">README и точки входа</td><td align="center" valign="middle">Купол и колонны</td></tr>
    <tr><td align="center" valign="middle">Стадион</td><td align="center" valign="middle">Тесты</td><td align="center" valign="middle">Чаша с мачтами, остальные площадки с трибуной и залы с круглой крышей</td></tr>
    <tr><td align="center" valign="middle">Библиотека</td><td align="center" valign="middle">Документы</td><td align="center" valign="middle">Колонны и треугольный фронтон</td></tr>
    <tr><td align="center" valign="middle">Торговый центр</td><td align="center" valign="middle">Картинки и статика</td><td align="center" valign="middle">Полосатые навесы, лавки</td></tr>
    <tr><td align="center" valign="middle">Дома и башни</td><td align="center" valign="middle">Остальной код</td><td align="center" valign="middle">Крыша по имени файла, этажи по числу строк</td></tr>
  </tbody>
</table>

Цвета города лежат в токенах `--cp-city-*` файла `frontend/src/styles/tokens.css`, у каждой темы свои. Главные:

<table align="center">
  <thead>
    <tr><th align="center" valign="middle">Роль</th><th align="center" valign="middle">Светлая тема</th><th align="center" valign="middle">Тёмная тема</th></tr>
  </thead>
  <tbody>
    <tr><td align="center" valign="middle">Земля</td><td align="center" valign="middle"><code>#e3d2b3</code></td><td align="center" valign="middle"><code>#2c2645</code></td></tr>
    <tr><td align="center" valign="middle">Квартал</td><td align="center" valign="middle"><code>#f6edda</code></td><td align="center" valign="middle"><code>#453d65</code></td></tr>
    <tr><td align="center" valign="middle">Парк и газон</td><td align="center" valign="middle"><code>#c3df97</code></td><td align="center" valign="middle"><code>#33493a</code></td></tr>
    <tr><td align="center" valign="middle">Дорога</td><td align="center" valign="middle"><code>#b7a284</code></td><td align="center" valign="middle"><code>#151222</code></td></tr>
    <tr><td align="center" valign="middle">Камень общественных зданий</td><td align="center" valign="middle"><code>#fbf5ea</code></td><td align="center" valign="middle"><code>#d9d0ea</code></td></tr>
    <tr><td align="center" valign="middle">Стекло</td><td align="center" valign="middle"><code>#5b6b8c</code></td><td align="center" valign="middle"><code>#2a2745</code></td></tr>
    <tr><td align="center" valign="middle">Горящее окно</td><td align="center" valign="middle"><code>#ffd66b</code></td><td align="center" valign="middle"><code>#ffd66b</code></td></tr>
  </tbody>
</table>

Цветов районов двенадцать, дальше они идут по кругу. Смена темы перекрашивает город сразу, без пересборки.

### Управление

Как в картах, кнопки пульта повторяют всё, что умеют мышь и клавиши.

<table align="center">
  <thead>
    <tr><th align="center" valign="middle">Действие</th><th align="center" valign="middle">Мышь</th><th align="center" valign="middle">Тачпад</th><th align="center" valign="middle">Касания</th><th align="center" valign="middle">Клавиши</th></tr>
  </thead>
  <tbody>
    <tr><td align="center" valign="middle">Сдвиг</td><td align="center" valign="middle">Правая кнопка или <kbd>Shift</kbd> и левая</td><td align="center" valign="middle">Два пальца</td><td align="center" valign="middle">Два пальца</td><td align="center" valign="middle"><kbd>WASD</kbd>, стрелки</td></tr>
    <tr><td align="center" valign="middle">Поворот и наклон</td><td align="center" valign="middle">Левая кнопка</td><td align="center" valign="middle">Нажать и вести</td><td align="center" valign="middle">Один палец</td><td align="center" valign="middle"><kbd>Shift</kbd> и стрелки</td></tr>
    <tr><td align="center" valign="middle">Масштаб</td><td align="center" valign="middle">Колесо</td><td align="center" valign="middle">Щипок</td><td align="center" valign="middle">Щипок</td><td align="center" valign="middle"><kbd>+</kbd> и <kbd>−</kbd></td></tr>
    <tr><td align="center" valign="middle">Исходный вид</td><td align="center" valign="middle">Кнопка пульта</td><td align="center" valign="middle">Кнопка пульта</td><td align="center" valign="middle">Кнопка пульта</td><td align="center" valign="middle"><kbd>0</kbd></td></tr>
  </tbody>
</table>

Колесо мыши и тачпад браузер отдаёт одним событием, поэтому устройство определяется по характеру прокрутки.

## Лендинг

Рассказ по прокрутке: город закреплён на экране и растёт, пока сменяются шаги «первые коммиты, рост, стройка, сегодня».

## Сбои

Экран сбоя занимает всё окно: картинка, что случилось и кнопка с выходом. На «нет страницы» нарисован пустой участок, на остальных сбоях значок на кнопке-кубике. Скелетов нет: город появляется целиком
