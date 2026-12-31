// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { emptyPlan, type Plan } from "../layout/plan";
import { groundOf, treesOf, type Ground } from "./ground";
import { roles } from "./sink";

const square: Array<[number, number]> = [
  [0, 0],
  [4, 0],
  [4, 4],
  [0, 4],
];

const planOf = (patch: Partial<Plan>): Plan => ({ ...emptyPlan(), ...patch });

// вершины треугольников и направление грани по обходу
function faces({ position, index }: Ground) {
  const point = (at: number) =>
    Array.from(position.slice(at * 3, at * 3 + 3)) as [number, number, number];
  return Array.from({ length: index.length / 3 }, (_, face) => {
    const corners = [0, 1, 2].map((corner) => index[face * 3 + corner] ?? 0);
    const [a, b, c] = corners.map(point) as [
      [number, number, number],
      [number, number, number],
      [number, number, number],
    ];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const;
    const cross = [
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0],
    ] as const;
    return { corners, points: [a, b, c], cross };
  });
}

const paints = ({ paint }: Ground) => [
  ...new Set(
    Array.from({ length: paint.length / 4 }, (_, at) =>
      [roles[paint[at * 4] ?? 0], paint[at * 4 + 1]].join(":"),
    ),
  ),
];

describe("земля", () => {
  it.each([
    ["по часовой", square],
    ["против часовой", square.toReversed()],
  ])("строит плиту без дна, стены наружу: обход %s", (_, points) => {
    const ground = groundOf(
      planOf({ surfaces: [{ points, bottom: 0, top: 0.35, ground: "block", district: 13 }] }),
    );
    const all = faces(ground);

    // крышка из двух треугольников и четыре стены по два
    expect(all).toHaveLength(10);
    for (const { corners, points: triangle, cross } of all) {
      const length = Math.hypot(...cross);
      for (const corner of corners) {
        const stored = Array.from(ground.normal.slice(corner * 3, corner * 3 + 3));
        stored.forEach((part, axis) =>
          expect(part / 127).toBeCloseTo((cross[axis] ?? 0) / length, 2),
        );
      }
      expect(cross[1]).toBeGreaterThanOrEqual(0);
      if (cross[1] > 0) continue;
      const middle = [0, 2].map((axis) => triangle.reduce((sum, p) => sum + (p[axis] ?? 0), 0) / 3);
      expect((middle[0]! - 2) * cross[0] + (middle[1]! - 2) * cross[2]).toBeGreaterThan(0);
    }
    expect(paints(ground)).toEqual(["block:1"]);
  });

  it("красит основание и парк без цвета района", () => {
    const ground = groundOf(
      planOf({
        surfaces: [
          { points: square, bottom: -2, top: 0, ground: "base" },
          { points: square, bottom: 0, top: 0.35, ground: "park", district: 2 },
        ],
      }),
    );

    expect(paints(ground)).toEqual(["base:255", "park:255"]);
  });

  it("кладёт дорогу, разметку с отступом и круг перекрёстка лицом вверх", () => {
    const ground = groundOf(
      planOf({
        roads: [
          {
            points: [
              [0, 0.06, 0],
              [2, 0.06, 0],
              [4, 0.06, 0],
            ],
            width: 1.3,
            trim: [1, 0],
          },
        ],
        junctions: [{ x: 4, y: 0.06, z: 0, radius: 0.65 }],
      }),
    );
    const all = faces(ground);

    expect(all.every(({ cross }) => cross[0] === 0 && cross[2] === 0 && cross[1] > 0)).toBe(true);
    expect(paints(ground)).toEqual(["road:255", "lane:255"]);
    const lane = Array.from({ length: ground.paint.length / 4 }, (_, at) => at)
      .filter((at) => roles[ground.paint[at * 4] ?? 0] === "lane")
      .map((at) => ground.position[at * 3] ?? 0);
    expect([Math.min(...lane), Math.max(...lane)]).toEqual([1, 4]);
    expect(all).toHaveLength(4 + 4 + 16);
  });
});

describe("деревья", () => {
  const grown = (count: number) =>
    planOf({
      trees: Array.from({ length: count }, (_, index) => ({ x: index, y: 0.35, z: 0, size: 1 })),
    });
  const count = (trees: ReturnType<typeof treesOf>) => ({
    trunk: trees.trunk.plot.length,
    crown: trees.crownCone.plot.length + trees.crownBall.plot.length,
  });

  it("ставит каждому дереву ствол и одну крону", () => {
    const trees = treesOf(grown(200), "owner/repo");

    expect(count(trees)).toEqual({ trunk: 200, crown: 200 });
    expect(trees.crownCone.plot.length).toBeGreaterThan(0);
    expect(trees.crownBall.plot.length).toBeGreaterThan(trees.crownCone.plot.length);
    expect(Array.from(trees.trunk.matrix.slice(12, 16))).toEqual([0, Math.fround(0.35), 0, 1]);
    expect(roles[trees.trunk.paint[0] ?? 0]).toBe("trunk");
    expect(roles[trees.crownBall.paint[0] ?? 0]).toMatch(/^leaf[1-4]$/);
    // дерево не участок: подсветка дома по номеру участка его не заденет
    expect(trees.trunk.plot[0]).toBe(0xffffffff);
  });

  it("деревьев не больше 40 000, лишние прореживаются по зерну", { timeout: 20_000 }, () => {
    const plan = grown(50_000);
    const trees = treesOf(plan, "owner/repo");

    expect(count(trees)).toEqual({ trunk: 40_000, crown: 40_000 });
    const places = (list: Float32Array) => list.filter((_, at) => at % 16 === 12);
    expect(places(treesOf(plan, "owner/repo").trunk.matrix)).toEqual(places(trees.trunk.matrix));
    expect(places(treesOf(plan, "owner/other").trunk.matrix)).not.toEqual(
      places(trees.trunk.matrix),
    );
    // редеет весь город, а не хвост списка
    expect(places(trees.trunk.matrix).at(-1)).toBeGreaterThan(49_900);
  });
});
