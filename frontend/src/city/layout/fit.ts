import { sides, type Point } from "./polygon";

export interface Rect {
  x: number;
  z: number;
  width: number;
  depth: number;
}

// на сколько частей делятся габариты участка при поиске места в стороне от центра
const cells = 8;

function inside([x, z]: Point, polygon: Point[]) {
  let odd = false;
  for (const [[ax, az], [bx, bz]] of sides(polygon))
    if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax)) odd = !odd;
  return odd;
}

// по какую сторону от прямой ab лежит точка
const turn = ([ax, az]: Point, [bx, bz]: Point, [x, z]: Point) =>
  (bx - ax) * (z - az) - (bz - az) * (x - ax);

function fits(ground: Point[], { x, z, width, depth }: Rect, angle: number) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([a = 0, b = 0]): Point => {
    const along = (a * width) / 2;
    const across = (b * depth) / 2;
    return [x + along * cos - across * sin, z + along * sin + across * cos];
  });
  if (!corners.every((corner) => inside(corner, ground))) return false;
  // углы внутри ещё не всё: изогнутая сторона участка может зайти между ними
  const edges = sides(corners);
  return !sides(ground).some(([from, to]) =>
    edges.some(
      ([a, b]) =>
        turn(a, b, from) * turn(a, b, to) < 0 && turn(from, to, a) * turn(from, to, b) < 0,
    ),
  );
}

export function fitRect(
  ground: Point[],
  [x, z]: Point,
  [wantWidth, wantDepth]: [width: number, depth: number],
  angle: number,
): Rect | null {
  const width = Math.max(1, wantWidth);
  const depth = Math.max(1, wantDepth);

  // стороны ужимаются вместе, но каждая не меньше 1: узкий участок не губит весь дом
  const shrunk = (px: number, pz: number): Rect | null => {
    const at = (t: number): Rect => ({
      x: px,
      z: pz,
      width: Math.max(1, width * t),
      depth: Math.max(1, depth * t),
    });
    if (fits(ground, at(1), angle)) return at(1);
    if (!fits(ground, at(0), angle)) return null;
    let low = 0;
    let high = 1;
    for (let step = 0; step < 10; step++) {
      const middle = (low + high) / 2;
      if (fits(ground, at(middle), angle)) low = middle;
      else high = middle;
    }
    return at(low);
  };

  const centered = shrunk(x, z);
  if (centered) return centered;

  // центр вершин у косого участка лежит с краю, поэтому место ищется по всем его габаритам
  const xs = ground.map(([px]) => px);
  const zs = ground.map(([, pz]) => pz);
  const left = Math.min(...xs);
  const top = Math.min(...zs);
  const stepX = (Math.max(...xs) - left) / cells;
  const stepZ = (Math.max(...zs) - top) / cells;
  let best: Rect | null = null;
  for (let column = 1; column < cells; column++)
    for (let row = 1; row < cells; row++) {
      const found = shrunk(left + stepX * column, top + stepZ * row);
      if (found && (!best || found.width * found.depth > best.width * best.depth)) best = found;
    }
  return best;
}
