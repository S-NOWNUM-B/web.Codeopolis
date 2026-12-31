// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import type { Kind } from "../kinds";
import type { Plot } from "../layout/plan";
import { building } from "./forms";
import { shapes, type Glow, type Shape, type Sink } from "./sink";

interface Piece {
  shape: Shape | Glow;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  turn: number;
}

function recorder() {
  const pieces: Piece[] = [];
  const windows: Piece[] = [];
  const paints: string[] = [];
  const sink: Sink = {
    tint: () => {},
    put: (shape, role, x, y, z, w, h, d, turn = 0) => {
      pieces.push({ shape, x, y, z, w, h, d, turn });
      paints.push(role);
    },
    window: (glow, x, y, z, w, h, turn) => {
      windows.push({ shape: glow, x, y, z, w, h, d: 0, turn });
    },
  };
  return { sink, pieces, windows, paints };
}

const plotOf = (kind: Kind, major: boolean, width: number, depth: number): Plot => ({
  building: 0,
  district: 0,
  path: "src/a.ts",
  kind,
  major,
  side: 2,
  x: 0,
  y: 0,
  z: 0,
  width,
  depth,
  angle: 0,
});

function build(plot: Plot, floors: number, recent: boolean, seed: string) {
  const record = recorder();
  building(plot, { floors, recent }, seed, record.sink);
  return record;
}

const sizes = [1, 1.5, 2.4, 3.8, 4.8, 6.4, 7.36];
const seeds = Array.from({ length: 40 }, (_, index) => `seed${index}`);
const floorsList = Array.from({ length: 12 }, (_, index) => index + 1);
const special: Kind[] = ["stadium", "library", "mall", "capitol"];

// все сочетания вида, размеров, этажей и зерна; этажи меняют только жилой дом
function everyHouse(visit: (plot: Plot, floors: number, seed: string) => void) {
  for (const width of sizes)
    for (const depth of sizes)
      for (const seed of seeds) {
        for (const floors of floorsList) visit(plotOf("house", false, width, depth), floors, seed);
        for (const kind of special)
          for (const major of [false, true]) visit(plotOf(kind, major, width, depth), 1, seed);
      }
}

describe("формы домов", () => {
  it("тот же вход даёт те же детали и окна", () => {
    for (const kind of ["house", ...special] as const) {
      const plot = plotOf(kind, true, 3.8, 2.4);
      const first = build(plot, 8, true, "repo");
      const second = build(plot, 8, true, "repo");
      expect(second.pieces).toEqual(first.pieces);
      expect(second.windows).toEqual(first.windows);
      expect(second.paints).toEqual(first.paints);
      expect(first.pieces.length).toBeGreaterThan(0);
    }
  });

  it("деталь и окно выходят за участок не больше чем на 0,2", { timeout: 60_000 }, () => {
    let worst = 0;
    let thinnest = Infinity;
    everyHouse((plot, floors, seed) => {
      const { pieces, windows } = build(plot, floors, true, seed);
      for (const list of [pieces, windows])
        for (const { x, z, w, d, turn } of list) {
          const cos = Math.abs(Math.cos(turn));
          const sin = Math.abs(Math.sin(turn));
          worst = Math.max(
            worst,
            Math.abs(x) + (cos * w + sin * d) / 2 - plot.width / 2,
            Math.abs(z) + (sin * w + cos * d) / 2 - plot.depth / 2,
          );
        }
      for (const { w, h, d } of pieces) thinnest = Math.min(thinnest, w, h, d);
    });
    expect(worst).toBeLessThanOrEqual(0.2 + 1e-9);
    // вывернутая наизнанку деталь рисуется чёрной
    expect(thinnest).toBeGreaterThan(0);
  });

  it("вместе дома используют все формы", () => {
    const used = new Set<Shape | Glow>();
    for (const kind of ["house", ...special] as const)
      for (const major of [false, true])
        for (const seed of seeds)
          for (const floors of [2, 5, 9])
            for (const recent of [false, true])
              for (const { shape } of build(plotOf(kind, major, 3.8, 3.8), floors, recent, seed)
                .pieces)
                used.add(shape);
    expect([...used].sort()).toEqual([...shapes].sort());
  });

  it("у недавно изменённого горят окна, у старого нет", () => {
    const plot = plotOf("house", false, 3.8, 3.8);
    const glows = (recent: boolean) =>
      seeds.flatMap((seed) => build(plot, 6, recent, seed).windows.map(({ shape }) => shape));
    const fresh = glows(true);
    const old = glows(false);
    const share = (list: Array<Shape | Glow>, glow: Glow) =>
      list.filter((item) => item === glow).length / list.length;

    expect(share(fresh, "lit")).toBeCloseTo(0.8, 1);
    expect(share(fresh, "evening")).toBe(0);
    expect(share(old, "lit")).toBe(0);
    expect(share(old, "evening")).toBeCloseTo(0.12, 1);
  });

  it.each<[string, Kind, boolean]>([
    ["стадион", "stadium", true],
    ["площадка или зал", "stadium", false],
    ["торговый центр", "mall", true],
    ["лавка", "mall", false],
    ["библиотека", "library", false],
    ["ратуша", "capitol", false],
  ])("свет и днём горит только у недавно изменённого: %s", (_, kind, major) => {
    const lights = (seed: string, recent: boolean) => {
      const { paints, windows } = build(plotOf(kind, major, 3.8, 3.8), 3, recent, seed);
      return paints.concat(windows.map(({ shape }) => shape)).filter((name) => name === "lit");
    };
    for (const seed of seeds) {
      expect(lights(seed, true)).not.toEqual([]);
      expect(lights(seed, false)).toEqual([]);
    }
  });

  it("свежесть меняет только свет в окнах, а не форму дома", () => {
    const place = ({ x, y, z, w, h, turn }: Piece) => ({ x, y, z, w, h, turn });
    for (const seed of seeds) {
      const plot = plotOf("house", false, 3.8, 3.8);
      const fresh = build(plot, 6, true, seed);
      const old = build(plot, 6, false, seed);
      expect(old.pieces).toEqual(fresh.pieces);
      expect(old.windows.map(place)).toEqual(fresh.windows.map(place));
    }
  });

  it("новый этаж не меняет крышу", () => {
    // между этими границами дом остаётся того же вида, меняется только высота
    for (const [low, high] of [
      [1, 3],
      [4, 6],
      [7, 12],
    ] as const)
      for (const seed of seeds) {
        const plot = plotOf("house", false, 3.8, 3.8);
        const forms = (floors: number) =>
          build(plot, floors, false, seed).pieces.map(({ shape }) => shape);
        for (let floors = low; floors <= high; floors++)
          expect(forms(floors), `${seed}, этажей ${floors}`).toEqual(forms(low));
      }
  });
});
