# План: раскладка города

Спецификация: [../specs/2026-12-30-city-layout-design.md](../specs/2026-12-30-city-layout-design.md). Задача трекера: CODP-11.

Результат: `planCity(city, name)` превращает ответ `GET /api/cities/{owner}/{name}` в план города, `stateAt(building, step)` даёт состояние здания на шаге. Экранов задача не меняет.

## Ограничения

- Всё в `frontend/src/city/`, без `three`, React и DOM. Новых библиотек нет
- TypeScript строгий, без `any`. Комментарии на русском и только о причинах
- Папки и пути сравниваются по кодам символов (`a < b`), не `localeCompare`
- Случайность только из имени репозитория в нижнем регистре, полных путей районов и файлов
- Основа это код мока: рабочая копия `.claude/worktrees/city-mock`, папка `frontend/src/pages/dev/city/`. Мок только читается и не удаляется до конца CODP-12
- Ветка `feat/city-layout` от `dev` в отдельной рабочей копии, один коммит на задачу, `Refs: CODP-11`
- Проверка из `frontend/`: `pnpm check && pnpm exec vp test --maxWorkers=2 && pnpm build && pnpm verify:no-gallery`
- Тесты пишутся первыми и сначала падают

## Что легко упустить

1. Город без зданий: `planCity` возвращает пустой план с радиусом 0
2. Все файлы снесены: участки есть у всех, состояния на последнем шаге `demolished`
3. Здание без событий или без путей: состояние `empty`, участок есть
4. Пути с пробелами и не латиницей: группируются и подписываются как есть
5. Один последний путь у нескольких зданий: у каждого свой участок

## Задача 1. История и состояние

Файлы: `history.ts`, `history.test.ts`.

```ts
export interface CityBuilding {
  paths: Array<[step: number, path: string]>;
  events: Array<[step: number, value: number]>;
}
export interface City {
  authors: string[];
  steps: Array<[time: number, authors: number[], renamesIncomplete: boolean]>;
  buildings: CityBuilding[];
}
export const REMOVED = -1;
export const BINARY = -2;
export const UNCOUNTED = -3;

export interface FileRecord { building: number; path: string; lines: number; standing: boolean }
export function recordsOf(city: City): FileRecord[]; // номер элемента это номер здания

export type State =
  | { status: "empty" }
  | { status: "demolished" }
  | { status: "standing"; floors: number; recent: boolean };
export function stateAt(building: CityBuilding, step: number): State;
```

- `path` это последний путь, `lines` наибольшее число строк за историю (отрицательные значения не в счёт, без строк 0), `standing` значит последнее событие не `REMOVED`
- `stateAt` берёт последнее событие не позже шага. Этажи `clamp(round(max(value, 1) ^ 0.52 / 2.2), 1, 12)`, у `BINARY` и `UNCOUNTED` один. `recent`: шаг события не меньше `step - 1`
- Тесты: до первого события `empty`; после сноса `demolished`; после возврата снова `standing`; двоичный, `UNCOUNTED` и 0 строк в один этаж, 100 строк в пять, 100 000 в двенадцать; `recent` на шаге события и следующем, но не через один; `recordsOf` берёт путь после переноса и наибольшие строки; здание без событий и путей не роняет разбор

## Задача 2. Виды файлов

Файлы: `kinds.ts`, `kinds.test.ts`.

```ts
export type Kind = "house" | "stadium" | "library" | "mall" | "capitol";
export function kindOf(path: string): Kind;
```

- Четыре выражения и порядок проверок из `files.ts` мока без изменений, одной таблицей `[вид, выражение]`
- Тесты: `README.md`, `src/main.ts`, `public/index.html`, `api/CodeopolisApplication.kt` это `capitol`; `src/main.test.ts` это `stadium`; `docs/branding/mark.SVG` это `mall`; `LICENSE` и `docs/design.md` это `library`; `src/utils/cx.ts` это `house`

## Задача 3. Районы

Файлы: `districts.ts`, `districts.test.ts`.

```ts
export interface District { path: string; label: string; members: number[] }
export function districtsOf(records: FileRecord[]): District[];
```

- Правила `split` из `files.ts` мока, но по всем записям, включая снесённые
- Дерево папок строится один раз за проход по путям; `filter` и копирование списков на каждом уровне запрещены
- Порядок районов: вложенные папки по кодам символов, затем остаток. `members` по пути, затем по номеру
- Без записей районов нет: `districtsOf([])` это `[]`
- `path` полный (у корня пустая строка). `label`: у корня «Центр», путь длиннее трёх частей это `первая/…/две последние`, при совпадении у двух районов оба получают полный путь
- Тесты: случаи из блока «подписи районов» в `city.test.ts` мока; снесённый файл остаётся в районе; `src/main/kotlin/a/api` и `src/test/kotlin/a/api` получают разные подписи; `B` раньше `b`; 50 000 файлов в одной папке группируются быстрее 1 с

## Задача 4. Крупные здания и размеры

Файлы: `footprints.ts`, `footprints.test.ts`.

```ts
export interface Footprint {
  building: number;
  district: number;
  path: string;
  kind: Kind;
  major: boolean;
  side: number;
}
export function footprintsOf(records: FileRecord[], districts: District[]): Footprint[];
```

- Из зданий с одним последним путём кандидатом остаётся стоящее, иначе с большим номером
- `capitol` крупный только у `README.md`; `mall`, `stadium`, `library` по одному на район: наибольшие `lines`, при равенстве первый по пути
- `side`: `min(3.8, 1.5 + √max(lines, 1) × 0.11)`, крупное 4.8, крупный капитолий 6.4
- Тесты: каждое правило отдельно, в том числе два здания с одним путём, где стоящее меньше снесённого по строкам

## Задача 5. Геометрия

Файлы: `layout/random.ts`, `layout/polygon.ts`, `layout/roads.ts`, `layout/polygon.test.ts`.

- `random.ts`, `polygon.ts`, `roads.ts` переносятся из мока
- `cutLine`, `subdivide` и `partition` получают последний параметр `depth`: после поиска по площади отступ разреза зажимается в `[min + depth, max - depth]` проекций вершин, а если зажать некуда, берётся середина
- Тесты: при весах 1 и 100 меньшая половина квадрата 10 × 10 не уже `depth`; в квадрате 3 × 3 при `depth = 2` и тех же весах разрез идёт посередине; при `depth = 0` результат прежний

## Задача 6. Прямоугольник внутри участка

Файлы: `layout/fit.ts`, `layout/fit.test.ts`.

```ts
export interface Rect { x: number; z: number; width: number; depth: number }
export function fitRect(
  ground: Point[], center: Point, want: [width: number, depth: number], angle: number,
): Rect | null;
```

- Прямоугольник внутри, когда все углы внутри многоугольника и ни одна его сторона не пересекает стороны прямоугольника
- Желаемые стороны не меньше 1. Не влезло: стороны `max(1, желаемая × t)`, `t` ищется делением пополам за 10 шагов
- Не влез и квадрат 1 × 1 в центре: перебираются точки сетки 7 × 7 по габаритам, берётся наибольший по площади. Нигде не влез: `null`
- Тесты: в просторном квадрате возвращается желаемое; в полосе 5 × 1,2 выходит ширина больше 1 и глубина не меньше 1; в треугольнике высотой 0,8 выходит `null`; в прямоугольном треугольнике с катетами 4 результат внутри и не меньше 1; в треугольнике (0,0) (10,0) (10,3) с центром (1; 0,15) результат не `null` и лежит внутри, то есть место нашла сетка

## Задача 7. Кварталы и план

Файлы: `layout/plan.ts`, `layout/blocks.ts`, `planCity.ts`, `planCity.test.ts`, `fixtures.ts`, `docs/architecture.md`, спецификация.

```ts
export interface Plot extends Footprint { x: number; y: number; z: number; width: number; depth: number; angle: number }
export function planCity(city: City, name: string): Plan; // plots[i].building === i
export function layoutBlocks(districts: District[], footprints: Footprint[], name: string): Plan; // blocks.ts
```

`Plan`, `Surface`, `Road`, `Tree` как в `plan.ts` мока. `blocks.ts` мока переносится с изменениями, нужными для участков не меньше 1 (проверены черновиком 30.12.2026):

| Что | Значение |
| --- | --- |
| Вес участка | `max(вес из спецификации, 12, 0,3 × крупнейший в квартале) × 1,5^неудач этого участка` |
| Парк | только в районе от 5 файлов |
| Вес района | не меньше 80; квартал, парк и район считаются по итоговым весам участков |
| Глубина разреза | районы 7, кварталы 4, участки 2,3 |
| Дом на участке | `fitRect` по изогнутому участку; желаемые стороны как в моке |
| Площадь города | сумма весов районов × 1,45 × 1,25^g |
| Неудачная попытка | `fitRect` вернул `null`, район или участок меньше 3 вершин, `partition` бросил исключение: раскладка заново |
| Рост `g` | +1 после неудачной попытки, если она пятая или дальше либо район выродился или `partition` бросил |
| Предел | 12 попыток, дальше `throw new Error("город не разложился")` |

- Участки района идут в порядке `members`. Зёрна: `seeded(name, "blocks")`, `seeded(name, district.path)`, `seeded(name, district.path, "lots")`
- Ни одно здание не пропускается молча. Без зданий `planCity` сразу возвращает пустой план с радиусом 0
- `fixtures.ts`: искусственные города по зерну; `repo.fixture.json`: копия `city-data.json` мока. Только для тестов
- Тесты участков на городах: один дом; один `README.md`; 2 и 3 дома; корень и две папки по 10 и по 26; корень и двадцать по 26; крупный капитолий рядом с одним домиком; этот репозиторий; все здания снесены; смесь стоящих, снесённых, без событий и трёх на одном пути; 600 и 3 000 файлов; 300 случайных. Участков по числу зданий и `plots[i].building === i`; стороны не меньше 1; прямоугольники не пересекаются; углы внутри квартала с допуском 0,05
- Отдельный тест на 50 000 файлов, в одной папке и в 1 000 папок, с тайм-аутом 30 с: участки у всех, стороны не меньше 1 (пересечения не считаются, это квадратичная проверка)
- Тест пустого города: `buildings: []` даёт пустой план с радиусом 0
- Тесты дорог из `city.test.ts` мока на этом репозитории, городе с одной папкой, 600 и 3 000 файлов и 20 случайных
- Тесты повторяемости: два вызова равны; `Owner/Repo` и `owner/repo` равны; другое имя даёт другой контур; 3 000 файлов быстрее 2 с
- В `docs/architecture.md` добавить, где раскладка; в таблицу чисел спецификации добавить значения выше

## Замер черновика

Черновик правил из задач 5–7 на коде мока, 30.12.2026, 70 городов: потерянных участков и пересечений нет, меньшая сторона 1, выход за квартал не больше 0,025, проверки дорог зелёные. Радиус города на этом репозитории 46 вместо 41. План на 3 000 файлов 155 мс, на 10 000 файлов 0,86 с (мок: 44 и 178 мс), на 50 000 файлов 1–3 с при не более чем одном повторе

## Не входит

Отрисовка и камера (CODP-12), получение города с сервера в интерфейсе (CODP-15), перенос в Web Worker.
