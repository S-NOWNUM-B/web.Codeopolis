// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import type { Point } from "./polygon";
import { between, seeded } from "./random";
import { partition, roadNetwork } from "./roads";

// середина случайного разброса: разрез идёт вдоль оси, без наклона
const straight = () => 0.5;

const rectangle = (width: number, depth: number): Point[] => [
  [0, 0],
  [width, 0],
  [width, depth],
  [0, depth],
];

describe("узлы дорог", () => {
  // первый разрез делит пополам, два следующих подходят к нему с разницей 1,5 из разных клеток
  const items = [16, 14, 15.5, 14.5].map((weight) => ({ weight }));

  it.each<[string, Point[], 0 | 1]>([
    ["строк", rectangle(40, 30), 0],
    ["столбцов", rectangle(30, 40), 1],
  ])("сливает перекрёстки из соседних %s", (_, outline, across) => {
    const { nodes } = partition(outline, items, straight, 0);

    // на общей границе половин остаются концы первого разреза и один общий перекрёсток
    expect(nodes.filter((node) => Math.abs(node[across] - 20) < 1e-3)).toHaveLength(3);
  });

  it("не повторяются и не дают дорог нулевой длины или двойных", () => {
    const random = seeded("nodes");
    const outline = rectangle(300, 300);
    const districts = Array.from({ length: 300 }, () => ({ weight: between(random, 1, 3) }));
    const { cuts, nodes } = partition(outline, districts, random, 7);
    const { edges } = roadNetwork(outline, cuts, nodes);
    const names = edges.map((edge) => edge.map((point) => point.join()).sort());

    expect(new Set(nodes).size).toBe(nodes.length);
    expect(names.filter(([from, to]) => from === to)).toEqual([]);
    expect(new Set(names.map((name) => name.join(" "))).size).toBe(edges.length);
  });
});

describe("сеть дорог", () => {
  // 4 900 узлов: перебор всех на каждом из 9 660 отрезков занимает секунды
  it("строится по решётке в 70 на 70 перекрёстков быстрее 0,5 с", { timeout: 60_000 }, () => {
    const size = 70;
    const grid = Array.from({ length: size }, (_, column) =>
      Array.from({ length: size }, (_, row): Point => [column * 10, row * 10]),
    );
    const rows = grid.map((_, row) => grid.map((column): Point => column[row] ?? [0, 0]));
    const cuts = [...grid, ...rows].flatMap((line) =>
      line.slice(1).map((to, index): [Point, Point] => [line[index] ?? to, to]),
    );
    const corner = (column: number, row: number): Point => grid[column]?.[row] ?? [0, 0];
    const last = size - 1;
    const outline = [corner(0, 0), corner(last, 0), corner(last, last), corner(0, last)];

    const started = performance.now();
    const { edges } = roadNetwork(outline, cuts, grid.flat());

    expect(performance.now() - started).toBeLessThan(500);
    expect(edges).toHaveLength(2 * size * last);
  });
});
