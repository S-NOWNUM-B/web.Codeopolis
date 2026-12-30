// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { fitRect, type Rect } from "./fit";
import type { Point } from "./polygon";

const corners = ({ x, z, width, depth }: Rect): Point[] => [
  [x - width / 2, z - depth / 2],
  [x + width / 2, z - depth / 2],
  [x + width / 2, z + depth / 2],
  [x - width / 2, z + depth / 2],
];

// у выпуклого многоугольника достаточно, чтобы углы лежали по одну сторону от каждой стороны
const contains = (polygon: Point[], rect: Rect) =>
  corners(rect).every(([x, z]) => {
    const turns = polygon.map(([ax, az], index) => {
      const [bx, bz] = polygon[(index + 1) % polygon.length] ?? [ax, az];
      return (bx - ax) * (z - az) - (bz - az) * (x - ax);
    });
    return turns.every((turn) => turn >= -1e-9) || turns.every((turn) => turn <= 1e-9);
  });

describe("прямоугольник внутри участка", () => {
  const square: Point[] = [
    [0, 0],
    [20, 0],
    [20, 20],
    [0, 20],
  ];

  it("в просторном участке отдаёт желаемое", () => {
    expect(fitRect(square, [10, 10], [3, 2], 0)).toEqual({ x: 10, z: 10, width: 3, depth: 2 });
  });

  it("поднимает желаемые стороны до единицы", () => {
    expect(fitRect(square, [10, 10], [0.2, 0.3], 0)).toEqual({
      x: 10,
      z: 10,
      width: 1,
      depth: 1,
    });
  });

  it("в узкой полосе ужимает стороны, не опуская их ниже единицы", () => {
    const strip: Point[] = [
      [0, 0],
      [5, 0],
      [5, 1.2],
      [0, 1.2],
    ];
    const rect = fitRect(strip, [2.5, 0.6], [3.8, 3.8], 0);

    expect(rect?.width).toBeGreaterThan(1);
    expect(rect?.depth).toBeGreaterThanOrEqual(1);
    expect(rect && contains(strip, rect)).toBe(true);
  });

  it("не находит места в треугольнике высотой 0,8", () => {
    const flat: Point[] = [
      [0, 0],
      [10, 0],
      [5, 0.8],
    ];

    expect(fitRect(flat, [5, 0.25], [2, 2], 0)).toBeNull();
  });

  it("вписывает дом в прямоугольный треугольник", () => {
    const corner: Point[] = [
      [0, 0],
      [4, 0],
      [0, 4],
    ];
    const rect = fitRect(corner, [4 / 3, 4 / 3], [3, 3], 0);

    expect(rect?.width).toBeGreaterThanOrEqual(1);
    expect(rect?.depth).toBeGreaterThanOrEqual(1);
    expect(rect && contains(corner, rect)).toBe(true);
  });

  it("ищет место по сетке, когда в центре не помещается и единица", () => {
    const wedge: Point[] = [
      [0, 0],
      [10, 0],
      [10, 3],
    ];
    const rect = fitRect(wedge, [1, 0.15], [2, 2], 0);

    expect(rect?.width).toBeGreaterThanOrEqual(1);
    expect(rect?.depth).toBeGreaterThanOrEqual(1);
    expect(rect && contains(wedge, rect)).toBe(true);
  });

  // участок с вырезом поворачивается, чтобы выступ пересекал каждую из четырёх сторон дома
  it.each<[string, (point: Point) => Point, [number, number]]>([
    ["дальнюю", ([x, z]) => [x, z], [6, 4]],
    ["левую", ([x, z]) => [10 - z, x], [4, 6]],
    ["ближнюю", ([x, z]) => [10 - x, 10 - z], [6, 4]],
    ["правую", ([x, z]) => [z, 10 - x], [4, 6]],
  ])("не накрывает выступ через %s сторону, даже когда все углы внутри", (_, turn, want) => {
    const notched: Point[] = [
      [0, 0],
      [10, 0],
      [10, 10],
      [5.5, 10],
      [5, 5],
      [4.5, 10],
      [0, 10],
    ];
    const rect = fitRect(notched.map(turn), turn([5, 4]), want, 0);
    const [tipX, tipZ] = turn([5, 5]);

    expect(rect?.width).toBeGreaterThanOrEqual(1);
    expect(rect?.depth).toBeGreaterThanOrEqual(1);
    // остриё выреза не должно оказаться внутри дома
    expect(
      rect &&
        Math.abs(tipX - rect.x) < rect.width / 2 - 1e-9 &&
        Math.abs(tipZ - rect.z) < rect.depth / 2 - 1e-9,
    ).toBe(false);
  });

  it("поворачивает прямоугольник на заданный угол", () => {
    const tall: Point[] = [
      [0, 0],
      [2, 0],
      [2, 10],
      [0, 10],
    ];

    expect(fitRect(tall, [1, 5], [6, 1.5], Math.PI / 2)).toEqual({
      x: 1,
      z: 5,
      width: 6,
      depth: 1.5,
    });
  });
});
