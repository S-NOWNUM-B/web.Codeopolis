import { area, center, clip, cutLine, type Point } from "./polygon";
import type { Random } from "./random";

export type Segment = [from: Point, to: Point];

// ближе этого новый перекрёсток переносится на уже существующий
const snap = 3;
const touch = 1e-6;

// расстояние от точки до отрезка и доля отрезка до ближайшей к ней точки
function project([x, z]: Point, [[ax, az], [bx, bz]]: Segment) {
  const dx = bx - ax;
  const dz = bz - az;
  const size = dx * dx + dz * dz;
  const t = size ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / size)) : 0;
  return { t, distance: Math.hypot(x - ax - dx * t, z - az - dz * t) };
}

const sides = (polygon: Point[]) =>
  polygon.map((from, index): Segment => [from, polygon[(index + 1) % polygon.length] ?? from]);

export function hull(points: Point[]): Point[] {
  const sorted = points.toSorted((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: Point[]) => {
    const result: Point[] = [];
    for (const point of list) {
      for (;;) {
        const a = result.at(-2);
        const b = result.at(-1);
        if (!a || !b) break;
        const turn = (b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0]);
        if (turn > 0) break;
        result.pop();
      }
      result.push(point);
    }
    return result.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.toReversed())];
}

// раздвигает контур от начала координат
export const expand = (polygon: Point[], by: number) =>
  polygon.map(([x, z]): Point => {
    const scale = 1 + by / (Math.hypot(x, z) || 1);
    return [x * scale, z * scale];
  });

// выпуклый многоугольник, отступивший внутрь на одну и ту же ширину от каждой стороны
export function inset(polygon: Point[], by: number) {
  const [cx, cz] = center(polygon);
  return sides(polygon).reduce((result, [[ax, az], [bx, bz]]) => {
    const length = Math.hypot(bx - ax, bz - az);
    if (length < touch) return result;
    let nx = (bz - az) / length;
    let nz = -(bx - ax) / length;
    if ((cx - ax) * nx + (cz - az) * nz > 0) [nx, nz] = [-nx, -nz];
    return clip(result, nx, nz, ax * nx + az * nz - by);
  }, polygon);
}

// режет выпуклый многоугольник по хорде между двумя точками его границы
function halves(polygon: Point[], a: Point, b: Point) {
  const loop = [...polygon];
  for (const point of [a, b]) {
    if (loop.includes(point)) continue;
    const at = sides(loop).findIndex((side) => project(point, side).distance < touch);
    if (at < 0) return null;
    loop.splice(at + 1, 0, point);
  }
  const [i, j] = [loop.indexOf(a), loop.indexOf(b)].sort((x, y) => x - y);
  if (i === undefined || j === undefined || i < 0) return null;
  const first = loop.slice(i, j + 1);
  const second = [...loop.slice(j), ...loop.slice(0, i + 1)];
  return area(first) > 1 && area(second) > 1 ? ([first, second] as const) : null;
}

// узлы по клеткам со стороной snap: перебор всех узлов на разрезе квадратичен по числу районов
function nodeGrid(initial: Point[]) {
  const nodes: Point[] = [];
  const numbers = new Map<Point, number>();
  const cells = new Map<number, Array<{ node: Point; number: number }>>();
  const cell = (value: number) => Math.floor(value / snap);
  // строк заведомо меньше миллиона, поэтому столбец и строка дают один ключ
  const key = (column: number, row: number) => column * 1e6 + row;

  const add = (node: Point) => {
    if (numbers.has(node)) return;
    const entry = { node, number: nodes.length };
    const at = key(cell(node[0]), cell(node[1]));
    const list = cells.get(at);
    if (list) list.push(entry);
    else cells.set(at, [entry]);
    numbers.set(node, entry.number);
    nodes.push(node);
  };
  initial.forEach(add);

  // узлы клеток вдоль отрезка с запасом в клетку, в порядке появления; точка это отрезок без длины
  const along = ([[ax, az], [bx, bz]]: Segment) => {
    const left = Math.min(ax, bx);
    const right = Math.max(ax, bx);
    const height = (x: number) =>
      az + ((bz - az) * (Math.max(left, Math.min(right, x)) - ax)) / (bx - ax);
    const found: Array<{ node: Point; number: number }> = [];
    for (let column = cell(left) - 1; column <= cell(right) + 1; column++) {
      const [from, to] =
        ax === bx ? [az, bz] : [height((column - 1) * snap), height((column + 2) * snap)];
      for (let row = cell(Math.min(from, to)) - 1; row <= cell(Math.max(from, to)) + 1; row++)
        for (const entry of cells.get(key(column, row)) ?? []) found.push(entry);
    }
    return found.sort((a, b) => a.number - b.number).map(({ node }) => node);
  };

  return { nodes, add, along, numberOf: (node: Point) => numbers.get(node) ?? -1 };
}

// делит город на ячейки районов; разрезы становятся дорогами, поэтому у них общие узлы
export function partition<T extends { weight: number }>(
  outline: Point[],
  items: T[],
  random: Random,
  depth: number,
) {
  const grid = nodeGrid(outline);
  const cuts: Segment[] = [];
  const cells: Array<[T, Point[]]> = [];

  const split = (polygon: Point[], list: T[]) => {
    const [first] = list;
    if (!first) return;
    if (list.length === 1) {
      cells.push([first, polygon]);
      return;
    }
    const { cut, nx, nz, offset } = cutLine(polygon, list, random, depth);
    const ends = sides(polygon).flatMap(([from, to]): Point[] => {
      const a = from[0] * nx + from[1] * nz - offset;
      const b = to[0] * nx + to[1] * nz - offset;
      if (a * b >= 0 && a !== 0) return [];
      const t = a / (a - b);
      return [[from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]];
    });
    const [start, end] = ends;
    if (!start || !end) throw new Error("разрез не пересёк участок");

    const border = sides(polygon);
    // при равном расстоянии берётся вершина участка, затем самый ранний узел
    const near = (point: Point) =>
      [...new Set([...polygon, ...grid.along([point, point])])]
        .filter((node) => border.some((side) => project(node, side).distance < touch))
        .map((node) => ({ node, gap: Math.hypot(node[0] - point[0], node[1] - point[1]) }))
        .filter(({ gap }) => gap < snap)
        .sort((a, b) => a.gap - b.gap)[0]?.node;
    // перенос отменяется, если он вырождает одну из половин
    let chord: Segment = [near(start) ?? start, near(end) ?? end];
    let parts = halves(polygon, ...chord);
    if (!parts) {
      chord = [start, end];
      parts = halves(polygon, ...chord);
    }
    if (!parts) throw new Error("разрез выродил участок");

    chord.forEach(grid.add);
    cuts.push(chord);
    const [a, b] = parts;
    const [ax, az] = center(a);
    const [under, over] = ax * nx + az * nz <= offset ? [a, b] : [b, a];
    split(under, list.slice(0, cut));
    split(over, list.slice(cut));
  };
  split(outline, items);

  return { cells, cuts, nodes: grid.nodes };
}

// контур и разрезы, разбитые в каждом узле: получается связная сеть из рёбер между перекрёстками
export function roadNetwork(outline: Point[], cuts: Segment[], nodes: Point[]) {
  const grid = nodeGrid(nodes);
  const edges: Segment[] = [];
  const degree = new Map<Point, number>();
  const seen = new Set<string>();
  for (const segment of [...sides(outline), ...cuts]) {
    const on = grid
      .along(segment)
      .map((node) => ({ node, ...project(node, segment) }))
      .filter(({ distance }) => distance < touch)
      .sort((a, b) => a.t - b.t);
    on.slice(1).forEach(({ node }, index) => {
      const from = on[index]?.node ?? node;
      const key = [grid.numberOf(from), grid.numberOf(node)].sort((a, b) => a - b).join(":");
      if (seen.has(key)) return;
      seen.add(key);
      edges.push([from, node]);
      for (const end of [from, node]) degree.set(end, (degree.get(end) ?? 0) + 1);
    });
  }
  return { edges, degree };
}
