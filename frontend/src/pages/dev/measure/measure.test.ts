// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { cityOf, file } from "@/city/fixtures";
import { buildScene, type SceneData } from "@/city/scene/build";
import { detailComplaint, expectedDetail, frameStats, sceneLoad } from "./measure";

const cell = (x: number, houses: number, windows: number) => ({
  plots: new Uint32Array(houses),
  x,
  z: 0,
  houses,
  windows,
});

describe("кадры", () => {
  it("среднее, 95-й процентиль и худший по интервалам", () => {
    const intervals = [...Array.from({ length: 19 }, () => 10), 210];

    expect(frameStats(intervals)).toEqual({
      frames: 20,
      meanMs: 20,
      fps: 50,
      p95Ms: 10,
      worstMs: 210,
    });
    expect(frameStats([...intervals, 300])?.p95Ms).toBe(210);
  });

  it("без интервалов чисел нет", () => {
    expect(frameStats([])).toBeNull();
  });
});

describe("набор клеток", () => {
  const small = { houses: 100, windows: 30, cells: [cell(0, 50, 10), cell(9, 50, 20)] };
  const big = {
    houses: 20_000,
    windows: 900_000,
    cells: Array.from({ length: 20 }, (_, index) => cell(index, 1000, 45_000)),
  };

  it("обычный город в обоих проходах виден целиком", () => {
    for (const pass of ["far", "near"] as const)
      expect(expectedDetail(small, pass)).toEqual({ level: "all", cells: 2, windows: 30 });
  });

  it("большой издали без окон, а вблизи с ближними клетками в пределах", () => {
    expect(expectedDetail(big, "far")).toEqual({ level: "far", cells: 0, windows: 0 });
    // пять клеток по 1000 домов это предел домов
    expect(expectedDetail(big, "near")).toEqual({ level: "near", cells: 5, windows: 225_000 });
  });

  it("неполный набор называется словами", () => {
    const expected = { level: "near", cells: 5, windows: 225_000 } as const;

    expect(detailComplaint(expected, { ...expected })).toBeNull();
    expect(detailComplaint(expected, { ...expected, cells: 4, windows: 180_000 })).toBe(
      "набор неполный: клеток 4 из 5, окон 180000 из 225000",
    );
    expect(detailComplaint(expected, null)).toBe("набор клеток не пришёл");
  });
});

it("считает экземпляры и байты земли с цветами вершин", () => {
  const { scene } = buildScene(cityOf([file("a.ts", 300)]), "owner/name");
  const { position, normal, index } = scene.ground;
  const count = (lists: SceneData["forms"] | SceneData["trees"]) =>
    Object.values(lists).reduce((sum, { plot }) => sum + plot.length, 0);

  expect(sceneLoad(scene)).toEqual({
    instances: count(scene.forms) + count(scene.trees),
    groundBytes:
      position.byteLength + normal.byteLength + index.byteLength + (position.length / 3) * 6,
  });
});
