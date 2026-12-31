// @vitest-environment node
import { Vector3 } from "three";
import { describe, expect, it } from "vite-plus/test";
import type { Plot } from "@/city/layout/plan";
import { pickPlot } from "./pick";

const plot = (patch: Partial<Plot>): Plot => ({
  building: 0,
  district: 0,
  path: "a.ts",
  kind: "house",
  major: false,
  side: 2,
  x: 0,
  y: 0.35,
  z: 0,
  width: 2,
  depth: 2,
  angle: 0,
  ...patch,
});

// взгляд вдоль -x на высоте первого этажа
const along = (plots: Plot[], heights: number[], z = 0, y = 1) =>
  pickPlot(new Vector3(50, y, z), new Vector3(-1, 0, 0), plots, Float32Array.from(heights));

describe("дом под курсором", () => {
  it("берёт ближний дом, а не первый по списку", () => {
    const plots = [plot({ x: 0 }), plot({ x: 10 }), plot({ x: -10 })];

    expect(along(plots, [3, 3, 3])).toBe(1);
  });

  it("проходит сквозь газон и мимо домов", () => {
    const plots = [plot({ x: 0 }), plot({ x: 10 })];

    expect(along(plots, [3, 0])).toBe(0);
    expect(along(plots, [0, 0])).toBe(-1);
    expect(along(plots, [3, 3], 5)).toBe(-1);
  });

  it("дома с одним путём различает по номеру участка", () => {
    const plots = [plot({ z: 0 }), plot({ z: 6 })];

    expect(along(plots, [3, 3], 0)).toBe(0);
    expect(along(plots, [3, 3], 6)).toBe(1);
  });

  it("высота считается от участка, а не от нуля", () => {
    const raised = [plot({ y: 2 })];

    expect(along(raised, [3], 0, 4.9)).toBe(0);
    expect(along(raised, [3], 0, 5.1)).toBe(-1);
    expect(along(raised, [3], 0, 1.9)).toBe(-1);
  });

  it("учитывает поворот участка", () => {
    // узкий участок, повёрнутый на четверть, вытянут поперёк луча
    const turned = (angle: number) => [plot({ width: 8, depth: 1, angle })];

    expect(along(turned(0), [3], 3)).toBe(-1);
    expect(along(turned(Math.PI / 2), [3], 3)).toBe(0);
    // ось x участка в плане идёт вдоль (cos, sin)
    expect(along(turned(Math.PI / 4), [3], 2)).toBe(0);
    const side = pickPlot(
      new Vector3(2.4, 50, 2.4),
      new Vector3(0, -1, 0),
      turned(Math.PI / 4),
      Float32Array.from([3]),
    );
    expect(side).toBe(0);
    const other = pickPlot(
      new Vector3(2.4, 50, -2.4),
      new Vector3(0, -1, 0),
      turned(Math.PI / 4),
      Float32Array.from([3]),
    );
    expect(other).toBe(-1);
  });

  it("дом за спиной камеры не выбирается", () => {
    expect(along([plot({ x: 80 })], [3])).toBe(-1);
  });
});
