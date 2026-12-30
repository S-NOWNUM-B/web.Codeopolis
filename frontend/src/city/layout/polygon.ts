import type { Random } from "./random";

export type Point = [x: number, z: number];
export type Segment = [from: Point, to: Point];

export const sides = (polygon: Point[]) =>
  polygon.map((from, index): Segment => [from, polygon[(index + 1) % polygon.length] ?? from]);

export function area(polygon: Point[]) {
  let sum = 0;
  polygon.forEach(([x, z], index) => {
    const [nx, nz] = polygon[(index + 1) % polygon.length] ?? [x, z];
    sum += x * nz - nx * z;
  });
  return Math.abs(sum) / 2;
}

export function center(polygon: Point[]): Point {
  const sum = polygon.reduce<Point>(([x, z], [px, pz]) => [x + px, z + pz], [0, 0]);
  return [sum[0] / polygon.length, sum[1] / polygon.length];
}

// часть выпуклого многоугольника по одну сторону прямой: nx*x + nz*z <= offset
export function clip(polygon: Point[], nx: number, nz: number, offset: number): Point[] {
  const result: Point[] = [];
  polygon.forEach((from, index) => {
    const to = polygon[(index + 1) % polygon.length] ?? from;
    const a = from[0] * nx + from[1] * nz - offset;
    const b = to[0] * nx + to[1] * nz - offset;
    if (a <= 0) result.push(from);
    if (a * b < 0) {
      const t = a / (a - b);
      result.push([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]);
    }
  });
  return result;
}

export function longestEdge(polygon: Point[]) {
  let angle = 0;
  let length = 0;
  polygon.forEach(([x, z], index) => {
    const [nx, nz] = polygon[(index + 1) % polygon.length] ?? [x, z];
    const size = Math.hypot(nx - x, nz - z);
    if (size > length) {
      length = size;
      angle = Math.atan2(nz - z, nx - x);
    }
  });
  return angle;
}

export function extent(polygon: Point[], angle: number) {
  const values = polygon.map(([x, z]) => x * Math.cos(angle) + z * Math.sin(angle));
  return Math.max(...values) - Math.min(...values);
}

export function inradius(polygon: Point[], [cx, cz]: Point) {
  let best = Infinity;
  polygon.forEach(([x, z], index) => {
    const [nx, nz] = polygon[(index + 1) % polygon.length] ?? [x, z];
    const length = Math.hypot(nx - x, nz - z);
    if (length < 0.01) return;
    best = Math.min(best, Math.abs((nx - x) * (z - cz) - (x - cx) * (nz - z)) / length);
  });
  return best === Infinity ? 0 : best;
}

// прямая nx*x + nz*z = offset, делящая площадь по весам первой и второй половины списка
export function cutLine(
  polygon: Point[],
  items: Array<{ weight: number }>,
  random: Random,
  depth: number,
) {
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  let cut = 1;
  let left = items[0]?.weight ?? 0;
  while (cut < items.length - 1 && left + (items[cut]?.weight ?? 0) / 2 < total / 2)
    left += items[cut++]?.weight ?? 0;

  // режем поперёк длинной стороны, иначе участки вытягиваются в щели
  let axis = longestEdge(polygon);
  if (extent(polygon, axis + Math.PI / 2) > extent(polygon, axis)) axis += Math.PI / 2;
  axis += (random() - 0.5) * 0.55;
  const nx = Math.cos(axis);
  const nz = Math.sin(axis);
  const values = polygon.map(([x, z]) => x * nx + z * nz);
  let low = Math.min(...values);
  let high = Math.max(...values);
  const target = (area(polygon) * left) / total;
  for (let step = 0; step < 24; step++) {
    const middle = (low + high) / 2;
    if (area(clip(polygon, nx, nz, middle)) < target) low = middle;
    else high = middle;
  }
  // полоса уже заданной глубины не вмещает участок, даже если по весу выходит так
  const from = Math.min(...values) + depth;
  const to = Math.max(...values) - depth;
  const offset = from < to ? Math.max(from, Math.min(to, low)) : (from + to) / 2;
  return { cut, nx, nz, offset };
}

// режет многоугольник на участки с площадью по весам, между участками остаётся проезд
export function subdivide<T extends { weight: number }>(
  polygon: Point[],
  items: T[],
  random: Random,
  gap: number,
  depth: number,
): Array<[T, Point[]]> {
  const [first] = items;
  if (!first) return [];
  if (items.length === 1) return [[first, polygon]];

  const { cut, nx, nz, offset } = cutLine(polygon, items, random, depth);

  const near = clip(polygon, nx, nz, offset - gap / 2);
  const far = clip(polygon, -nx, -nz, -offset - gap / 2);
  return [
    ...subdivide(near, items.slice(0, cut), random, gap, depth),
    ...subdivide(far, items.slice(cut), random, gap, depth),
  ];
}

export function densify(polygon: Point[], step = 1.6): Point[] {
  return polygon.flatMap((from, index) => {
    const to = polygon[(index + 1) % polygon.length] ?? from;
    const count = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / step));
    return Array.from({ length: count }, (_, part): Point => {
      const t = part / count;
      return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
    });
  });
}
