// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import type { Plot } from "../layout/plan";
import { collector, roles, shapes } from "./sink";

const plot: Plot = {
  building: 0,
  district: 14,
  path: "a.ts",
  kind: "house",
  major: false,
  side: 2,
  x: 10,
  y: 1,
  z: -5,
  width: 4,
  depth: 2,
  angle: Math.PI / 2,
};

// матрицы по столбцам, как в three
const apply = (matrix: Float32Array, at: number, [x, y, z]: [number, number, number]) =>
  [0, 1, 2].map(
    (row) =>
      (matrix[at + row] ?? 0) * x +
      (matrix[at + 4 + row] ?? 0) * y +
      (matrix[at + 8 + row] ?? 0) * z +
      (matrix[at + 12 + row] ?? 0),
  );

const close = (actual: number[], expected: number[]) =>
  expected.forEach((value, index) => expect(actual[index]).toBeCloseTo(value, 5));

describe("сборщик экземпляров", () => {
  it("матрица окна у повёрнутого участка лежит на стене", () => {
    const sink = collector({ windows: true });
    sink.begin(0, plot);
    // правая стена дома шириной 4: x = 2, окно смотрит по +x участка
    sink.window("glass", 2, 0.15, 0.5, 0.24, 0.28, Math.PI / 2);
    const { glass } = sink.windowResult();

    // участок повёрнут на четверть: его ось x это ось z мира, а ось z это минус x
    close(apply(glass, 0, [0, 0, 0]), [9.5, 1.15, -3]);
    close(apply(glass, 0, [-0.5, 1, 0]), [9.38, 1.43, -3]);
    close(apply(glass, 0, [0.5, 0, 0]), [9.62, 1.15, -3]);
  });

  it("переводит деталь в мир и помечает участком, районом и долями краски", () => {
    const sink = collector();
    sink.begin(3, plot);
    sink.tint(0.5, 1, 0.2);
    sink.put("box", "wall", 1, 0.5, 0, 2, 3, 1);
    sink.put("box", "roof", 0, 0, 0, 1, 1, 1);
    sink.put("box", "trim", 0, 0, 0, 1, 1, 1);
    const { box } = sink.result();

    close(apply(box.matrix, 0, [0, 0, 0]), [10, 1.5, -4]);
    close(apply(box.matrix, 0, [0.5, 1, 0.5]), [9.5, 4.5, -3]);
    expect([...box.plot]).toEqual([3, 3, 3]);
    expect([...box.paint]).toEqual([
      roles.indexOf("wall"),
      2,
      128,
      255,
      roles.indexOf("roof"),
      2,
      51,
      0,
      roles.indexOf("trim"),
      2,
      0,
      0,
    ]);
    expect(Object.keys(sink.result())).toEqual([...shapes]);
  });

  it("считает верх и окна текущего дома, а без windows матрицы окон не копит", () => {
    const sink = collector();
    sink.begin(0, plot);
    sink.tint(1, 1, 1);
    sink.put("box", "wall", 0, 0.5, 0, 1, 2, 1);
    sink.window("lit", 0, 3, 0, 0.24, 0.28, 0);
    expect(sink.height()).toBeCloseTo(3.28);
    expect(sink.windows()).toBe(1);

    sink.begin(1, plot);
    expect(sink.height()).toBe(0);
    expect(sink.windows()).toBe(0);
    sink.put("box", "wall", 0, 0, 0, 1, 1, 1);
    // краски прошлого дома к следующему не переходят
    expect(Array.from(sink.result().box.paint.slice(4))).toEqual([roles.indexOf("wall"), 2, 0, 0]);
    expect(Object.values(sink.windowResult()).map((list) => list.length)).toEqual([0, 0, 0]);
  });
});
