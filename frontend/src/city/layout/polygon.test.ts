// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { cutLine, extent, subdivide, type Point } from "./polygon";
import { partition } from "./roads";

const square = (side: number): Point[] => [
  [0, 0],
  [side, 0],
  [side, side],
  [0, side],
];
// середина случайного разброса: разрез идёт вдоль оси, без наклона
const straight = () => 0.5;
const uneven = [{ weight: 1 }, { weight: 100 }];
const width = (polygon: Point[]) => Math.min(extent(polygon, 0), extent(polygon, Math.PI / 2));

describe("разрез с заданной глубиной", () => {
  it("не делает меньшую половину уже глубины", () => {
    const { nx, offset } = cutLine(square(10), uneven, straight, 2);

    expect(nx).toBeCloseTo(1);
    expect(offset).toBeCloseTo(2);
  });

  it("режет посередине, когда глубина не помещается с обеих сторон", () => {
    expect(cutLine(square(3), uneven, straight, 2).offset).toBeCloseTo(1.5);
  });

  it("без глубины делит площадь строго по весам", () => {
    expect(cutLine(square(10), uneven, straight, 0).offset).toBeCloseTo(10 / 101, 4);
  });

  it("держит глубину у участков, за вычетом половины проезда", () => {
    const parts = subdivide(square(10), uneven, straight, 0.45, 2);

    expect(parts).toHaveLength(2);
    expect(Math.min(...parts.map(([, shape]) => width(shape)))).toBeCloseTo(2 - 0.45 / 2);
  });

  it("держит глубину у районов", () => {
    const { cells } = partition(square(10), uneven, straight, 2);

    expect(cells.map(([, shape]) => width(shape)).sort((a, b) => a - b)).toEqual([
      expect.closeTo(2),
      expect.closeTo(8),
    ]);
  });
});
