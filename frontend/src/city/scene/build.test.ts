// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { cityOf, file, gone, measureCity, repoCity } from "../fixtures";
import type { City } from "../history";
import { kindOf } from "../kinds";
import { planCity } from "../planCity";
import { buildScene, type SceneData } from "./build";
import { bigCity, isBig, nearCells, nearLimit } from "./cells";
import { roles, shapes, type Instances } from "./sink";

const name = "owner/measure";
const slow = { timeout: 60_000 };

// большие наборы строятся один раз на все тесты
const built = new Map<string, ReturnType<typeof buildScene> & { time: number }>();
function measured(standing: number, demolished = 0) {
  const key = `${standing}+${demolished}`;
  let result = built.get(key);
  if (!result) {
    const city = measureCity(standing, demolished);
    const started = performance.now();
    result = { ...buildScene(city, name), time: performance.now() - started };
    built.set(key, result);
  }
  return result;
}

const instances = (scene: SceneData) =>
  [...Object.values(scene.forms), ...Object.values(scene.trees)].reduce(
    (sum, { plot }) => sum + plot.length,
    0,
  );

// самая тяжёлая выборка окон: у обычного города видны все
function visibleWindows(scene: SceneData) {
  if (!isBig(scene.houses, scene.windows)) return scene.windows;
  return Math.max(
    ...scene.cells.map(({ x, z }) =>
      nearCells(scene.cells, x, z).reduce((sum, at) => sum + (scene.cells[at]?.windows ?? 0), 0),
    ),
  );
}

const ofPlot = ({ plot, paint }: Instances, index: number) =>
  [...plot.keys()].filter((at) => plot[at] === index).map((at) => roles[paint[at * 4] ?? 0]);

describe("сборка сцены", () => {
  const city = cityOf([
    file("a.ts", 300),
    gone("old.ts", 500),
    { paths: [[0, "never.ts"]], events: [] },
  ]);
  const { scene, windowsOf } = buildScene(city, name);

  it("снесённый и непостроенный участок это газон без деталей", () => {
    expect([...scene.states.floors].map((floors) => floors > 0)).toEqual([true, false, false]);
    for (const index of [1, 2]) {
      expect(shapes.flatMap((shape) => ofPlot(scene.forms[shape], index))).toEqual(["lawn"]);
      expect(ofPlot(scene.forms.box, index)).toEqual(["lawn"]);
      expect(scene.heights[index]).toBe(0);
    }
    const { matrix, plot } = scene.forms.box;
    const at = plot.indexOf(1) * 16;
    const { width, depth } = scene.plan.plots[1]!;
    expect(Math.hypot(matrix[at]!, matrix[at + 2]!)).toBeCloseTo(width);
    expect(matrix[at + 5]).toBeCloseTo(0.02);
    expect(Math.hypot(matrix[at + 8]!, matrix[at + 10]!)).toBeCloseTo(depth);
  });

  it("кладёт состояния, высоты и счётчики по номерам участков", () => {
    expect(scene.plan.plots.map(({ path }) => path)).toEqual(["a.ts", "old.ts", "never.ts"]);
    expect([...scene.states.value]).toEqual([300, -1, 0]);
    expect([...scene.states.recent]).toEqual([1, 0, 0]);
    expect(scene.states.floors[0]).toBe(9);
    // высота над участком, без его собственной
    expect(scene.heights[0]).toBeGreaterThan(9 * 0.55);
    expect(scene.houses).toBe(1);
    expect(scene.windows).toBeGreaterThan(0);
    expect(Object.keys(scene.plan).sort()).toEqual(["labels", "plots", "radius"]);
  });

  // по радиусу ставятся камера и карта теней: край за ним выпал бы из кадра
  it.each<[string, City]>([
    ["один дом", city],
    ["этот репозиторий", repoCity],
    ["5 000 зданий", measureCity(5000)],
  ])("радиус доходит до края города: %s", (_, given) => {
    const edge = planCity(given, name)
      .surfaces.filter(({ ground }) => ground === "base")
      .flatMap(({ points }) => points.map(([x, z]) => Math.hypot(x, z)));

    expect(buildScene(given, name).scene.plan.radius).toBeCloseTo(Math.max(...edge));
  });

  it("отдаёт окна клетки из своих копий: переданные массивы сцены ему не нужны", () => {
    const own = buildScene(city, name);
    const windows = () => Object.values(own.windowsOf(0)).reduce((sum, m) => sum + m.length, 0);
    const before = windows();
    expect(before).toBe(own.scene.windows * 16);

    const { states, cells } = own.scene;
    const buffers = [states.floors, states.recent, states.value, cells[0]!.plots].map(
      (array) => array.buffer as ArrayBuffer,
    );
    structuredClone(buffers, { transfer: buffers });
    cells.length = 0;

    expect(windows()).toBe(before);
    expect(Object.values(windowsOf(7)).map((list) => list.length)).toEqual([0, 0, 0]);
  });

  it("регистр имени не меняет город", () => {
    const lower = buildScene(repoCity, "owner/codeopolis");
    const upper = buildScene(repoCity, "Owner/Codeopolis");

    expect(upper.scene).toEqual(lower.scene);
    expect(upper.windowsOf(0)).toEqual(lower.windowsOf(0));
    expect(buildScene(repoCity, "owner/other").scene.forms).not.toEqual(lower.scene.forms);
  });

  it("один файл: одна клетка", () => {
    const one = buildScene(cityOf([file("a.ts")]), name).scene;

    expect(one.cells.map((cell) => [...cell.plots])).toEqual([[0]]);
  });

  it("город без зданий собирается пустым", () => {
    const empty = buildScene(cityOf([]), name).scene;

    expect([empty.houses, empty.windows, empty.cells, empty.ground.index.length]).toEqual([
      0,
      0,
      [],
      0,
    ]);
  });

  // у большого города в кварталах есть вытянутые треугольники, которые переворачивает округление
  it.each([
    ["настоящий репозиторий", () => buildScene(repoCity, name)],
    ["20 000 домов", () => measured(20_000)],
  ])("в земле нет граней с нормалью вниз: %s", slow, (_, city) => {
    const { position, normal, index } = city().scene.ground;
    let down = 0;
    for (let at = 0; at < index.length; at += 3) {
      const [a, b, c] = [index[at]!, index[at + 1]!, index[at + 2]!].map((v) => v * 3);
      const y =
        (position[b! + 2]! - position[a! + 2]!) * (position[c!]! - position[a!]!) -
        (position[b!]! - position[a!]!) * (position[c! + 2]! - position[a! + 2]!);
      if (y < 0 || normal[a! + 1]! < 0) down++;
    }

    expect(index.length).toBeGreaterThan(0);
    expect(down).toBe(0);
  });
});

describe("сборка больших городов", () => {
  it("measureCity(5000) не большой, окон больше 350 000, есть всё разнообразие", slow, () => {
    const { scene, windowsOf } = measured(5000);

    expect(isBig(scene.houses, scene.windows)).toBe(false);
    expect(scene.windows).toBeGreaterThan(350_000);
    expect(scene.windows).toBeLessThanOrEqual(bigCity.windows);
    expect(new Set(scene.plan.plots.map(({ path }) => kindOf(path))).size).toBe(5);
    expect(scene.states.floors.includes(12)).toBe(true);
    const all = scene.cells.map((_, cell) => windowsOf(cell));
    for (const glow of ["glass", "lit", "evening"] as const)
      expect(all.reduce((sum, windows) => sum + windows[glow].length, 0)).toBeGreaterThan(0);
  });

  it("обычный город: клеток не больше 8", slow, () => {
    expect(measured(5000).scene.cells.length).toBeLessThanOrEqual(8);
  });

  it("20 000 стоящих: большой, клетки и выборка в пределах", slow, () => {
    const { scene } = measured(20_000);

    expect(isBig(scene.houses, scene.windows)).toBe(true);
    expect(Math.max(...scene.cells.map((cell) => cell.houses))).toBeLessThanOrEqual(1200);
    for (const { x, z } of scene.cells) {
      const chosen = nearCells(scene.cells, x, z).map((at) => scene.cells[at]!);
      expect(chosen.length).toBeGreaterThan(0);
      expect(chosen.length).toBeLessThanOrEqual(nearLimit.cells);
      expect(chosen.reduce((sum, cell) => sum + cell.houses, 0)).toBeLessThanOrEqual(
        nearLimit.houses,
      );
      expect(chosen.reduce((sum, cell) => sum + cell.windows, 0)).toBeLessThanOrEqual(
        nearLimit.windows,
      );
    }
  });

  it("50 000 участков собираются", slow, () => {
    const { scene } = measured(20_000, 30_000);

    expect(scene.plan.plots).toHaveLength(50_000);
    expect(scene.houses).toBe(20_000);
  });

  it.each([
    [5000, 0],
    [20_000, 0],
    [20_000, 30_000],
    [4500, 45_000],
  ])(
    "данные экземпляров не больше 45 МБ: %i стоящих и %i снесённых",
    slow,
    (standing, demolished) => {
      const { scene, time } = measured(standing, demolished);
      const bytes = 76 * instances(scene) + 64 * visibleWindows(scene);
      const { position, normal, index, paint } = scene.ground;
      // цвета вершин добавит главный поток: по 6 байт
      const ground =
        position.byteLength +
        normal.byteLength +
        index.byteLength +
        paint.byteLength +
        (position.length / 3) * 6;
      const mb = (value: number) => (value / 1e6).toFixed(1);
      process.stdout.write(
        `замер ${standing}+${demolished}: экземпляры ${mb(bytes)} МБ, земля ${mb(ground)} МБ, ` +
          `окон ${scene.windows}, видимых ${visibleWindows(scene)}, клеток ${scene.cells.length}, ` +
          `сборка ${Math.round(time)} мс\n`,
      );

      expect(bytes).toBeLessThanOrEqual(45_000_000);
    },
  );
});
