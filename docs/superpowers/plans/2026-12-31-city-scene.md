# План: 3D-сцена и страница города

> Для исполнителей: использовать `superpowers:subagent-driven-development` или `superpowers:executing-plans`. Шаги идут через тест: сначала красный, потом код, потом зелёный.

Спецификация: [../specs/2026-12-31-city-scene-design.md](../specs/2026-12-31-city-scene-design.md). Задача трекера: CODP-12. Спецификация обязательна, план только раскладывает её на работу.

**Цель:** разобранный репозиторий открывается городом по адресу `/app/{owner}/{name}` и не нагружает машину посетителя.

**Устройство:** воркер скачивает историю и считает план, детали домов и землю в типизированные массивы. Главный поток только создаёт `InstancedMesh` и рисует по требованию. Расчёт в `src/city/scene/` не знает о React и DOM и проверяется в Node.

**Стек:** `three` 0.188.0, `@react-three/fiber` 9.8.2, `@react-three/drei` 10.7.9 (только `CameraControls`), `@types/three` 0.188.0, React 19.3.1, TanStack Query.

## Общие ограничения

- Мок лежит в `.claude/worktrees/city-mock/frontend/src/pages/dev/city/` и не закоммичен. Только читать: не менять, не запускать в этой папке git, не удалять
- Перед кодом с API библиотеки сверяться с Context7, а не с памятью
- CSP `default-src 'self'; script-src 'self'`: без `blob:` и `data:` воркеров, wasm и CDN. `Text`, `Environment` и прочие помощники drei с загрузкой не брать
- Других новых библиотек нет. Интерфейс из кита `src/components/`, цвета только из токенов `src/styles/tokens.css`. Свой блок начинается строкой `// Своё, потому что: …`
- Имена файлов и веток из репозиториев выводятся только текстом
- TypeScript строгий, без `any`, глобального `JSX` нет. `pnpm check` без предупреждений. Комментарии по-русски и только о причинах
- Тяжёлое по одному: тесты `pnpm exec vp test --maxWorkers=2`. Полный набор перед сдачей: `pnpm check && pnpm exec vp test --maxWorkers=2 && pnpm build && pnpm verify:no-gallery` из `frontend/`
- Ветка `feat/city-scene` от вершины `docs/city-scene`, в этом же worktree. Коммит: `type(city): …` по-русски в прошедшем времени, 7–25 слов, в теле строка на каждый файл, `Refs: CODP-12`, без атрибуции ИИ. Без push и merge

## Что легко пропустить

1. Один путь у нескольких домов и больше 50 000 зданий: подсказка и подсветка идут по номеру участка, сборка не падает (задачи 3 и 6)
2. Уход со страницы во время расчёта: воркер остановлен, обновлений состояния нет (задачи 4 и 7)
3. Смена темы на большом городе вблизи и при открытой подсказке: газон, подсветка и догруженные окна в новой теме (задача 6)
4. Город из одного файла или из файлов только в корне: камера не внутри дома, `maxDistance` не меньше `minDistance`, клетка одна (задачи 3 и 5)
5. Большой город: приблизил, отдалил, приблизил снова, и окна вернулись (задачи 4 и 6)
6. Телефон свернул вкладку и потерял WebGL-контекст: после возврата город виден (задачи 6 и 10, руками)

## Решения плана

Уточняют спецификацию, любое можно отменить.

- Подсветка осветляет экземпляры самого дома на 0,28 к белому, отдельной сетки нет. Выходит 67 вызовов вместо 68
- Одиннадцать крупных форм: куб, цилиндр, колонна (верх 0,83 низа), мачта (верх 0,62 низа), конус, пирамида, купол, свод, двускатная крыша, кольцо стадиона и широкое кольцо крыши стадиона
- Газон это плоский куб среди крупных форм: состояние дома меняет только экземпляры, землю пересобирать не нужно
- Порог большого города (500 000 окон) и предел ближних окон это разные числа: второй начинается с 340 000 и уточняется тестом и замером, иначе не уложиться в 45 МБ
- У земли нормали `Int8`, цвета `Uint16`. Предел байт для земли не задаётся: число записывается в спецификацию
- Город, где мало стоящих и очень много снесённых домов, по спецификации не большой. Он добавлен в замер, порог по числу участков без замера не вводится
- Деревьев не больше 40 000, лишние прореживаются по зерну: без этого репозиторий с тысячами удалённых файлов выходит за 45 МБ
- Своих блоков два: подсказка у курсора и сворачиваемая легенда (в ките таких нет)
- Двухпиксельный порог окна считается в CSS-пикселях, на большом городе теней нет
- Воркер принимает и готовую историю: так работает страница замера

## Файлы

| Файл | Отвечает за |
| --- | --- |
| `src/city/history.ts` | плюс `valueAt` |
| `src/city/scene/sink.ts` | формы, роли красок, приёмник деталей, сборщик экземпляров |
| `src/city/scene/forms.ts` | из каких деталей состоит дом |
| `src/city/scene/paint.ts` | роль и район в цвет по токенам |
| `src/city/scene/ground.ts` | земля, дороги, перекрёстки, деревья |
| `src/city/scene/cells.ts` | клетки, большой город, уровень подробности |
| `src/city/scene/build.ts` | история в данные сцены и окна клетки |
| `src/city/scene/protocol.ts`, `handler.ts`, `city.worker.ts` | сообщения, обработчик, тонкая обёртка |
| `src/api/cities.ts` | соединение с воркером для страницы |
| `src/components/city/scene/` | камера, пульт, меши, луч, подписи, холст |
| `src/components/city/city-states.tsx`, `city-legend.tsx`, `city-tooltip.tsx` | состояния, легенда, подсказка |
| `src/pages/CityPage.tsx` | маршрут, запрос, шапка |
| `src/pages/dev/measure/MeasurePage.tsx` | замер, только разработка |

## Задача 1. Зависимости, токены города, системная тема

**Файлы:** `package.json`, `pnpm-lock.yaml`, `src/styles/tokens.css`, `src/app/theme.ts`, `src/app/RootLayout.tsx`, `src/test-setup.ts`, `src/pages/LandingPage.test.tsx` (повторная подмена `matchMedia`), новый `src/app/theme.test.tsx`.

**Даёт:** `useTheme(): Theme` (следит за классом `dark-mode` на `<html>` через `useSyncExternalStore` и `MutationObserver`) и токены:

`--cp-city-{base,block,park,tint,road,lane,stone,dome,glass,lit,trim,field,trunk,sky,earth,ambient,sun,sun-color,label,label-edge,label-text}`, `--cp-city-leaf-{1..4}`, `--cp-city-district-{1..12}` (только `:root`). Значения обеих тем дословно из `palettes` и `districtColors` в `palette.ts` мока.

- [ ] `pnpm add -E three@0.188.0 @react-three/fiber@9.8.2 @react-three/drei@10.7.9` и `pnpm add -DE @types/three@0.188.0`
- [ ] Тесты: «смена темы системы на открытой странице меняет класс», «`?theme=` главнее системы», «`useTheme` отдаёт новую тему после смены класса». Подмена `matchMedia` получает `addEventListener` и `removeEventListener`
- [ ] Код, проверки, коммит

## Задача 2. Формы домов и краски

**Файлы:** `src/city/scene/{sink,forms,paint}.ts`, их тесты, `src/city/history.ts` и его тест.

**Даёт:**

```ts
export const shapes = ["box", "cylinder", "column", "mast", "cone", "pyramid", "dome", "vault",
  "gable", "ring", "rim", "litBox", "litPyramid", "smallBox", "smallCylinder"] as const;
export type Shape = (typeof shapes)[number];
export const roles = ["wall", "roof", "stone", "dome", "glass", "lit", "trim", "field", "trunk",
  "leaf1", "leaf2", "leaf3", "leaf4", "road", "lane", "base", "block", "park", "lawn"] as const;
export type Role = (typeof roles)[number];
export type Glow = "glass" | "lit" | "evening";

export interface Sink {
  tint(wallHue: number, wallLight: number, roofHue: number): void; // доли 0..1
  put(shape: Shape, role: Role, x: number, y: number, z: number,
      w: number, h: number, d: number, turn?: number): void; // координаты участка, y это низ
  window(glow: Glow, x: number, y: number, z: number, w: number, h: number, turn: number): void; // y это низ
}
export interface Instances { matrix: Float32Array; paint: Uint8Array; plot: Uint32Array }
export type Windows = Record<Glow, Float32Array>; // матрицы по 16 чисел

// сборщик переводит координаты участка в мир: поворот на -angle и сдвиг
export function collector(options?: { windows?: boolean }): Sink & {
  begin(index: number, plot: Plot): void;
  height(): number; // верх текущего дома
  windows(): number; // окон у текущего дома
  result(): Record<Shape, Instances>;
  windowResult(): Windows; // пусто без options.windows
};

export interface Tones {
  roles: Record<Exclude<Role, "wall" | "roof">, Color>; // block ещё без цвета района
  districts: Color[]; // 12
  tint: number;
  sky: Color; earth: Color; ambient: number; sun: number; sunColor: Color;
  label: string; labelEdge: string; labelText: string;
}
export function readTones(style: CSSStyleDeclaration): Tones;
export function paintColor(paint: Uint8Array, index: number, tones: Tones, into: Color): Color;

export function building(plot: Plot, state: { floors: number; recent: boolean }, seed: string, sink: Sink): void;
export function valueAt(building: CityBuilding, step: number): number | undefined;
```

Каждая единичная форма занимает ящик `[-0.5, 0.5] × [0, 1] × [-0.5, 0.5]`, поэтому `w, h, d` это габариты детали. Окно в моке задано центром, здесь низом: `y = центр - h / 2`. `paint` это четыре байта на экземпляр: номер роли, район (`plot.district % 12`, без района 255), две доли разброса.

Цвет (как в моке): стена это цвет района с `offsetHSL(lerp(-0.015, 0.015, a), 0, lerp(-0.07, 0.09, b))`, крыша `offsetHSL(lerp(-0.04, 0.02, a), -0.12, -0.2)`, квартал это `block`, смешанный с цветом района на `tint`, газон это `park`, остальное токен роли.

`building` переносит `buildings.ts` мока: те же пять видов, те же ветки дома, те же правила горящих окон (`recent` горит с вероятностью 0,8, иначе 0,12 окон вечерние). Зерно `seeded(seed, plot.path, "building")` и `seeded(seed, plot.path, "night")`. Окна идут в `window`, светящиеся объёмы (лампы, фонари, витрина) в `litBox` и `litPyramid`. Двери, трубы, надстройки, антенны, полосы навеса и мелкие стойки идут в `smallBox` и `smallCylinder`.

- [ ] Тесты: «тот же вход даёт те же детали и окна»; «деталь и окно выходят за участок не больше чем на 0,2» (записывающий `Sink`; пять видов, крупные и обычные; `w` и `d` независимо из 1, 1,5, 2,4, 3,8, 4,8, 6,4, 7,36; этажи 1..12; 40 зёрен); «матрица окна у повёрнутого участка лежит на стене»; «вместе дома используют все формы»; «у недавно изменённого горят окна, у старого нет»; «краска стены и квартала повторяет формулу мока»; «`valueAt` берёт последнее событие не позже шага»
- [ ] Код. Вылеты мока ужимаются по обеим осям участка: радиусы (конус крыши, барабан, кольцо и колоннада купола капитолия) считаются от `min(w, d)`, цоколь капитолия, навес и флаг не дальше `0,2` от края
- [ ] Проверки, коммит

## Задача 3. Земля, деревья, клетки, сборка сцены

**Файлы:** `src/city/scene/{ground,cells,build}.ts`, их тесты, `src/city/fixtures.ts`. **Берёт:** задачу 2.

**Даёт:**

```ts
export interface Ground { position: Float32Array; normal: Int8Array; index: Uint32Array; paint: Uint8Array }
export function groundOf(plan: Plan): Ground; // без нижних граней
// не больше 40 000 деревьев, лишние прореживаются по зерну
export function treesOf(plan: Plan, seed: string): Record<"trunk" | "crownCone" | "crownBall", Instances>;

export interface Cell { plots: Uint32Array; x: number; z: number; houses: number; windows: number }
export function cellsOf(plots: Plot[], floors: Uint8Array, windows: Uint32Array): Cell[];
export const bigCity = { houses: 5000, windows: 500_000 };
export const nearLimit = { cells: 8, houses: 5000, windows: 340_000 };
export const isBig = (houses: number, windows: number) => boolean; // строго больше bigCity
export function nearCells(cells: Cell[], x: number, z: number): number[];

export interface States { floors: Uint8Array; recent: Uint8Array; value: Int32Array } // floors 0: не стоит
export interface SceneData {
  plan: Plan; // только plots, labels, radius: прочее главному потоку не нужно
  states: States;
  forms: Record<Shape, Instances>;
  ground: Ground;
  trees: ReturnType<typeof treesOf>;
  heights: Float32Array; // по участкам, у газона 0
  cells: Cell[];
  houses: number;
  windows: number;
}
export function buildScene(city: City, name: string): { scene: SceneData; windowsOf(cell: number): Windows };
export function measureCity(standing: number, gone?: number): City; // fixtures.ts
```

Индекс в `states`, `heights` и `Instances.plot` это номер участка в `plan.plots`. Шаг последний: `city.steps.length - 1`. Зерно `name.toLowerCase()`. Участок без стоящего дома получает один `box` роли `lawn` высотой 0,02 по размеру участка. `windowsOf` держит свои копии плана, состояний и клеток: массивы сцены уходят из воркера без копирования.

Клетки: стоящие участки делятся пополам по медиане вдоль длинной стороны, пока в клетке больше 1 200. `nearCells`: ближние к точке первыми, пока не превышен `nearLimit`.

`measureCity`: в папке 20 файлов, по одному `README.md`, `main.ts`, `*.test.ts`, `*.md`, `assets/*.png` и 15 `.ts`; 10 шагов истории, около 10% файлов менялись на последнем; строки `floor(random() ** 2 * 1500)` по зерну. `gone` это снесённые сверх стоящих. В тестах и на странице замера имя города `owner/measure`: от имени зависят формы и число деревьев. Ожидается у `measureCity(5000)` около 390 000 окон.

- [ ] Тесты: «снесённый и непостроенный участок это газон без деталей»; «регистр имени не меняет город»; «`measureCity(5000)` не большой, окон больше 350 000, есть окна всех трёх видов и дома в 12 этажей»; «20 000 стоящих: большой, в клетке не больше 1 200, выбранные клетки в пределах `nearLimit`»; «обычный город: клеток не больше 8»; «один файл: одна клетка»; «50 000 участков собираются»; «деревьев не больше 40 000»; «в земле нет граней с нормалью вниз». Наборам около 50 000 участков нужен явный срок теста, как в `planCity.test.ts`
- [ ] Тест объёма на `measureCity(5000)`, `(20000)`, `(20000, 30000)`, `(4500, 45000)`: `76 × (формы + деревья) + 64 × видимые окна` не больше 45 МБ (видимые: все у обычного города, самая тяжёлая выборка `nearCells` из центров клеток у большого). Байты земли (`position`, `normal`, `index`, `paint` и цвета по 6 на вершину) и время сборки пишутся в вывод без проверки. Не уложились: снижается `nearLimit.windows`, число идёт в спецификацию
- [ ] Код, проверки, коммит

## Задача 4. Воркер и соединение

**Файлы:** `src/city/scene/{protocol,handler}.ts`, `city.worker.ts`, `src/api/cities.ts`, тесты обработчика и соединения. **Берёт:** задачу 3.

**Даёт:**

```ts
export type Failure = "not-found" | "busy" | "network" | "layout";
export type Request =
  | { type: "load"; url: string }
  | { type: "build"; city: City; name: string }
  | { type: "windows"; cell: number };
export interface Loaded { scene: SceneData; name: string; branch: string; analyzedAt: string; ms: number }
export type Reply =
  | { type: "ready" }
  | ({ type: "scene" } & Loaded)
  | { type: "windows"; cell: number; windows: Windows }
  | { type: "failed"; kind: Failure; cell?: number };

export function createHandler(post: (reply: Reply, transfer: Transferable[]) => void, fetcher?: typeof fetch):
  (request: Request) => Promise<void>;

export class CityError extends Error { readonly kind: Failure }
export interface CityConnection {
  readonly id: number;
  load(): Promise<Loaded>;
  build(city: City, name: string): Promise<Loaded>;
  windows(cell: number): Promise<Windows>; // пока ждём, повторный вызов отдаёт то же обещание
  close(): void; // останавливает воркер и отклоняет ждущие
}
export function openCity(owner: string, name: string, spawn?: () => Worker): CityConnection;
export function useCityConnection(owner: string, name: string): CityConnection | null;
```

Адрес `/api/cities/{owner}/{name}`. Имя и ветка из `X-City-Name` и `X-City-Branch` через `decodeURIComponent`, дата из `X-City-Analyzed-At`. 404 это `not-found`, 429 `busy`, прочий отказ, сбой `fetch` и обрыв тела `network`, исключение сборки `layout`. Падение воркера до `ready` это `network` (не скачался сам файл), после `ready` это `layout`. Упавший воркер останавливается, следующий `load` или `build` поднимает новый через `spawn`: иначе «Повторить» обращается к мёртвому. Воркер создаётся `new Worker(new URL("../city/scene/city.worker.ts", import.meta.url), { type: "module" })`, отвечает `self.postMessage(reply, { transfer })`. В список передачи входят формы, деревья, земля, состояния, высоты и окна.

`useCityConnection` это `useSyncExternalStore` над хранилищем: подписка открывает воркер, отписка закрывает, `setState` в эффекте не нужен.

- [ ] Тесты: каждый вид отказа, в том числе падение до и после `ready`; заголовки декодируются; `post` в тесте делает `structuredClone(reply, { transfer })`, после этого окна клетки запрашиваются и не пусты; `failed` с `cell` отклоняет именно этот запрос; `close` отклоняет ждущие и останавливает воркер; поздний ответ после `close` ничего не делает; после падения до `ready` повторный `load` зовёт `spawn` второй раз и получает город; отписка хука закрывает соединение
- [ ] Код, проверки, коммит

## Задача 5. Камера и пульт

**Файлы:** в `src/components/city/scene/`: `camera.ts`, `actions.ts`, `keys.ts`, `label-fit.ts`, `page-zoom.ts`, `navigation.tsx`, `controls.tsx`, тесты. **Берёт:** задачу 1. Идёт параллельно задачам 2–4.

Перенос из мока вместе с `camera.test.ts` и `labelFit.test.ts`; имена файлов как в `src/components/`. Отличия:

```ts
export interface CityControls {
  hold(action: Action): void;
  release(action: Action): void;
  reset(): void;
  look(distance: number, azimuth: number): void; // сразу, без разгона: для замера
}
export function actionOfKey(event: KeyboardEvent): Action | null; // null в input, textarea, select, contenteditable
export function nearFor(distance: number): number; // Math.max(1, distance / 50)
export function useWheelMode(): [Swipe, (next: Swipe) => void]; // localStorage "cp-wheel", по умолчанию "pan"
export function Controls(props: {
  controls: RefObject<CityControls | null>;
  wheel: Swipe;
  onWheelChange: (next: Swipe) => void;
}); // кнопки мока и кнопка кита «Колесо приближает» с aria-pressed
export function Navigation(props: {
  radius: number;
  wheel: Swipe;
  controls: Ref<CityControls>;
  onStart: () => void; // началось управление камерой
  onSleep: () => void; // камера остановилась, передаётся в CameraControls
});
```

- [ ] Тесты мока зелёные; новые: «клавиши не перехватываются в поле ввода», «выбор колеса переживает перезагрузку», «передняя плоскость растёт с расстоянием», «у города радиусом 3 предел дальности не меньше ближнего»
- [ ] Код, проверки, коммит

## Задача 6. Меши и холст

**Файлы:** в `src/components/city/scene/`: `meshes.ts`, `pick.ts`, `labels-in-view.ts`, `labels.tsx`, `label.tsx`, `label-texture.ts`, `city-scene.tsx`, тесты; `src/city/scene/cells.ts` и его тест (уровень подробности). **Берёт:** задачи 3 и 5.

**Даёт:**

```ts
export const windowPixels = (distance: number, height: number) =>
  (0.24 * height) / (2 * distance * Math.tan((16 * Math.PI) / 180));
export function detailOf(big: boolean, distance: number, height: number): "all" | "near" | "far";

export function unitGeometry(shape: Shape | "trunk" | "crownCone" | "crownBall" | "pane"): BufferGeometry;
// всё, что есть в сцене, кроме подписей и света; без React и WebGL, поэтому проверяется в Node
export function cityMeshes(scene: SceneData): {
  readonly group: Group;
  detail(level: "all" | "near" | "far"): void;
  cell(index: number, windows: Windows | null): void; // null освобождает
  paint(tones: Tones, theme: Theme): void;
  highlight(plot: number | null): void;
  dispose(): void;
};
export function pickPlot(origin: Vector3, direction: Vector3, plots: Plot[], heights: Float32Array): number; // -1
export function labelsInView(labels: Plan["labels"], sizes: number[], camera: Camera, limit?: number): Plan["labels"];

export interface Hover { plot: number; x: number; y: number }
export function CityScene(props: {
  scene: SceneData;
  windows: (cell: number) => Promise<Windows>;
  wheel: Swipe;
  controls: Ref<CityControls>;
  onHover: (hover: Hover | null) => void;
  onFrame?: (renderer: WebGLRenderer) => void;
  onDetail?: (state: { level: "all" | "near" | "far"; cells: number; windows: number }) => void;
});
```

Поведение:

- `pane` это плоскость `[-0.5, 0.5] × [0, 1]` лицом к `+z`. Матрица экземпляров это тот же массив, что пришёл из воркера; `computeBoundingSphere`; `raycast` выключен
- Тени бросают земля, деревья, крупные и светящиеся формы; окна и мелкие детали нет. На большом городе теней нет
- Окна: стекло с освещением, горящие без освещения, вечерние днём как стекло, ночью как горящие
- `frameloop="demand"`, `flat`, `dpr={[1, 2]}`; тени считаются один раз (`shadowMap.autoUpdate = false`), смещение `-0.15 / (far - near)` камеры тени. Ни один `useFrame` не зовёт `invalidate` без удерживаемого действия
- `near` камеры по `nearFor`, `far` это `radius * 40`
- Уровень и набор клеток пересчитываются по `onSleep` камеры и при первом показе. `all`: все клетки. `far`: деревья и мелкие детали скрыты, окон нет. `near`: деревья, мелкие детали и клетки `nearCells` от цели камеры. Клетка запрашивается один раз за пребывание в наборе; выход из набора освобождает её и снимает отметку; ответ на уже ненужную выбрасывается; отказ снимает отметку
- Дом ищется `pickPlot` по движению и нажатию над холстом; при зажатой кнопке подсказки нет, после поворота отпускание её не открывает; начало управления камерой зовёт `onHover(null)`
- Подписи: `labelsInView` по остановке камеры, дальше наложения прячет `visibleLabels`; перед первой текстурой ждут `document.fonts.load`
- Цвета из `readTones` при каждой смене `useTheme`. Геометрия не пересобирается; клетка, добавленная позже, красится в текущей теме
- `webglcontextrestored`: пересчитать тени и `invalidate`
- Материалы и геометрии освобождаются при уходе

- [ ] Тесты: «единичная форма занимает свой ящик» (каждая из `shapes` и `pane`: на этом держится тест вылета); «матрица сетки это тот же массив»; «вызовы на `measureCity(5000)` со всеми клетками и на `(20000)` с клетками `nearCells`»: настоящие видимые меши плюс 24 подписи не больше 68, с повторным счётом отбрасывающих тень не больше 100; «луч берёт ближний дом, мимо газона, по номеру при одинаковом пути»; «подписи только из кадра, не больше 24, крупные первыми»; «издали без окон и деревьев, вблизи с клетками, обычный город подробен»; «смена красок перекрашивает газон, подсвеченный дом и клетку, добавленную после»; «вечерние окна горят только в тёмной теме»; «приблизил, отдалил, приблизил: клетка запрошена снова» (выбор клеток для запроса вынесен в чистую функцию)
- [ ] Код, проверки, коммит

## Задача 7. Страница города и переход с главной

**Файлы:** `src/pages/CityPage.tsx` и тест, `src/components/city/{city-states,city-legend,city-tooltip}.tsx`, `src/app/routes.tsx`, `src/pages/LandingPage.tsx` и тест, `src/api/analyses.ts`, `src/pages/dev/gallery/City.tsx`. **Берёт:** задачи 4, 5 и 6.

Маршрут `app/:owner/:name` только ленивый. `HydrateFallback` корня показывает индикатор вместо пустоты.

Запрос:

```ts
const connection = useCityConnection(owner, name);
useQuery({
  queryKey: ["city", owner.toLowerCase(), name.toLowerCase(), connection?.id],
  queryFn: () => connection!.load(),
  enabled: Boolean(connection),
  retry: false, networkMode: "always", refetchOnWindowFocus: false, refetchOnReconnect: false,
  staleTime: Infinity, gcTime: 0, structuralSharing: false,
});
```

WebGL 2 проверяется до открытия соединения.

На готовом городе страница берёт `useWheelMode` и передаёт значение в `Controls` и `CityScene`, держит ссылку `CityControls`, зовёт `useNoPageZoom`.

Состояния:

| Вид | Заголовок | Текст | Кнопка |
| --- | --- | --- | --- |
| `loading` | Строим город | | |
| `not-found` | Этого города ещё нет | Репозиторий не разбирался или город уже вытеснен | Построить |
| `busy` | Сервер занят | Слишком много запросов, попробуйте через минуту | Повторить |
| `network` | Город не загрузился | Проверьте сеть: сервер не отвечает | Повторить |
| `layout` | Город не разложился | Это ошибка на нашей стороне | На главную |
| `empty` (`houses === 0`) | В городе пусто | Все файлы репозитория удалены, строить нечего | На главную |
| `no-webgl` | Браузер без 3D | Для города нужен WebGL 2, включите его или откройте другой браузер | На главную |

Шапка: «Codeopolis» ссылкой на главную, имя, ветка, дата разбора (`ru-RU`, `dateStyle: "long"`), при `location.state.stale` «по сохранённой копии: GitHub не отвечал», кнопка «Обновить». «Построить» и «Обновить» ведут на `/?repo={owner}/{name}`.

Легенда (`<details>`, открыта на экране от 1000 × 700): пять видов с подписями из `CityPage.tsx` мока, «Этажи растут вместе с числом строк», «Светятся окна: файл менялся в последних коммитах», до 24 районов по числу стоящих домов с цветом `var(--cp-city-district-N)` и «и ещё N». Подсказка: путь, «строк: N», «двоичный файл» или «строки не подсчитаны», вид.

Главная: `analyzeRepository` возвращает ещё `owner` и `name`; после успеха переход на `/app/{owner}/{name}` с `state: { stale }`; `?repo=owner/name` (только `^[\w.-]+/[\w.-]+$`) заполняет поле ссылкой `https://github.com/…`. `LandingView` не меняется: его `result` нужен моку главной.

- [ ] Тесты: каждое состояние; без сети видно «Повторить»; возврат на вкладку не зовёт `load` снова; уход зовёт `close`; шапка с пометкой о копии; легенда с «и ещё N»; главная переходит на город и заполняет поле из `?repo=`. Из `CityPage.test.tsx` мока переносятся «кнопка действует, пока нажата», «вернуть исходный вид», «на пульте все кнопки», «щипок над пультом и легендой не увеличивает страницу»; новый «кнопка колеса меняет `wheel` у сцены». Тесты главной с текстом «Город построен» переписываются на адрес и `state`. Соединение и `CityScene` в тестах подменяются
- [ ] Код; в галерее состояния, легенда, подсказка и пульт; проверки, коммит

## Задача 8. Замер и сборка

**Файлы:** `src/pages/dev/measure/MeasurePage.tsx`, `src/app/routes.tsx`, `scripts/verify-no-gallery.ts`. **Берёт:** задачу 7.

- [ ] `/dev/measure` внутри `DEV`-ветки, с `devMarker`. Наборы через `build`: 5 000; 20 000; 20 000 и 30 000 снесённых; 4 500 и 45 000 снесённых. У каждого два прохода по 20 секунд с отдельными числами: издали (исходный вид) и вблизи (`look` на расстояние `0,19 × высота холста`, дождаться `onDetail` с клетками и их окнами, потом облёт через `look` на каждый `requestAnimationFrame`)
- [ ] На экране: средние и худшие кадры, уровень, клетки и окна, вызовы и треугольники из `gl.info.render` (отдельно первый кадр с тенями), байты буферов, время сборки; через 3 секунды после облёта прирост `gl.info.render.frame`, он должен быть 0
- [ ] `verify:no-gallery` дополнительно падает, если кусок из `dist/index.html` содержит `THREE.WebGLRenderer`, и падает, если такой строки нет ни в одном куске (иначе сторож станет всегда зелёным). Сначала убедиться, что он краснеет при статическом импорте `CityPage`
- [ ] Проверки, коммит

## Задача 9. Документы

**Файлы:** `docs/design.md` (город: перспектива вместо изометрии, пять видов, токены), `docs/architecture.md` (сцена, воркер, маршрут), `README.md`, спецификация раскладки (анимация перемотки в CODP-13), спецификация сцены (подсветка, число вызовов, предел ближних окон). Делается ведущим.

## Задача 10. Приёмка

Делается ведущим, ничего из этого не заменяет отчёт исполнителя.

- [ ] Полный набор проверок на точном SHA
- [ ] `docker compose up --build`: разобрать репозиторий, открыть город за nginx, в консоли нет нарушений CSP, воркер и подписи работают
- [ ] Покой на настоящей странице: после наведения, смены темы и догрузки окон перехватить `drawElements` и `drawElementsInstanced` у `WebGL2RenderingContext.prototype`, за 3 секунды вызовов нет
- [ ] Firefox в обеих темах: репозиторий проекта, большой и с большим числом удалённых файлов; ширины 375, 768, 1440
- [ ] Замер на Mac; телефон по Wi-Fi (`pnpm dev --host` только на время замера): снимки `/dev/measure` и настоящая страница города, где руками проверяются щипок, поворот, нажатие на дом, свернуть и вернуть вкладку. Числа в спецификацию
- [ ] Независимое ревью `git diff 1ae510d...HEAD`
- [ ] Показ владельцу. Вливание только по его слову

## Порядок

1 → 2 → 3 → 4, рядом с ними 5 → затем 6 → 7 → 8 → 9 → 10. Одновременно не больше двух исполнителей, и только когда их файлы не пересекаются.
