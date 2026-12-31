// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import type { Plot } from "../layout/plan";
import {
  bigCity,
  cellsFor,
  cellsOf,
  detailOf,
  fov,
  isBig,
  nearCells,
  nearLimit,
  windowPixels,
  type Cell,
} from "./cells";

const plot = (x: number, z: number): Plot => ({
  building: 0,
  district: 0,
  path: "a.ts",
  kind: "house",
  major: false,
  side: 2,
  x,
  y: 0.35,
  z,
  width: 2,
  depth: 2,
  angle: 0,
});

// участки в ряд вдоль x
const row = (count: number) => Array.from({ length: count }, (_, index) => plot(index, index % 3));

const cell = (x: number, houses = 100, windows = 100): Cell => ({
  plots: new Uint32Array(),
  x,
  z: 0,
  houses,
  windows,
});

describe("клетки", () => {
  it("делит стоящие участки пополам вдоль длинной стороны, пока в клетке больше 1 200", () => {
    const plots = row(3000);
    const floors = new Uint8Array(3000).fill(1);
    floors[0] = 0;
    const windows = new Uint32Array(3000).fill(2);
    const cells = cellsOf(plots, floors, windows);

    expect(cells.map((item) => item.houses)).toEqual([749, 750, 750, 750]);
    expect(cells.map((item) => item.windows)).toEqual([1498, 1500, 1500, 1500]);
    const taken = cells.flatMap((item) => [...item.plots]).sort((a, b) => a - b);
    expect(taken).toEqual(Array.from({ length: 2999 }, (_, index) => index + 1));
    // половины не перекрываются по длинной стороне
    const spans = cells.map((item) => [Math.min(...item.plots), Math.max(...item.plots)]);
    expect(spans.sort(([a = 0], [b = 0]) => a - b)).toEqual([
      [1, 749],
      [750, 1499],
      [1500, 2249],
      [2250, 2999],
    ]);
    expect(cells[0]?.x).toBeCloseTo(375);
  });

  it("город, вытянутый по z, делит по z", () => {
    const plots = row(2000).map(({ x, z }) => plot(z, x));
    const cells = cellsOf(plots, new Uint8Array(2000).fill(1), new Uint32Array(2000));

    expect(cells.map((item) => Math.round(item.z))).toEqual([500, 1500]);
  });

  it("делит и клетку, где окон больше, чем рисуется вблизи", () => {
    const floors = new Uint8Array(100).fill(12);
    const windows = new Uint32Array(100).fill(nearLimit.windows / 80);
    const cells = cellsOf(row(100), floors, windows);

    expect(cells.map((item) => item.houses)).toEqual([50, 50]);
  });

  it("без стоящих домов клеток нет", () => {
    expect(cellsOf(row(3), new Uint8Array(3), new Uint32Array(3))).toEqual([]);
  });

  it("большой город начинается строго выше порогов", () => {
    expect(isBig(bigCity.houses, bigCity.windows)).toBe(false);
    expect(isBig(bigCity.houses + 1, 0)).toBe(true);
    expect(isBig(1, bigCity.windows + 1)).toBe(true);
  });

  it("берёт ближние клетки первыми и останавливается на пределе", () => {
    const far = Array.from({ length: 12 }, (_, index) => cell(index * 10));
    expect(nearCells(far, 0, 0)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(nearCells(far, 111, 0)).toEqual([11, 10, 9, 8, 7, 6, 5, 4]);

    const heavy = [cell(0, 100, nearLimit.windows), cell(10, 100, 1), cell(20, 1, 0)];
    expect(nearCells(heavy, 0, 0)).toEqual([0]);
    const crowded = [cell(0, nearLimit.houses - 1), cell(10, 2), cell(20, 1)];
    expect(nearCells(crowded, 0, 0)).toEqual([0]);
  });
});

describe("уровень подробности", () => {
  it("окно в два пикселя это граница между видом издали и вблизи", () => {
    const height = 900;
    const border = (0.24 * height) / (2 * 2 * Math.tan((fov * Math.PI) / 360));

    expect(windowPixels(border, height)).toBeCloseTo(2);
    expect(detailOf(true, border * 0.99, height)).toBe("near");
    expect(detailOf(true, border * 1.01, height)).toBe("far");
    // чем выше холст, тем крупнее то же окно
    expect(detailOf(true, border * 1.01, height * 2)).toBe("near");
  });

  it("обычный город подробен с любого расстояния", () => {
    expect(detailOf(false, 1, 900)).toBe("all");
    expect(detailOf(false, 1e6, 900)).toBe("all");
  });

  it("издали окон нет, вблизи они у ближних клеток, у обычного города у всех", () => {
    const cells = Array.from({ length: 12 }, (_, index) => cell(index * 10));

    expect(cellsFor("far", cells, 0, 0)).toEqual([]);
    expect(cellsFor("near", cells, 111, 0)).toEqual(nearCells(cells, 111, 0));
    expect(cellsFor("all", cells, 0, 0)).toEqual([...cells.keys()]);
  });
});
