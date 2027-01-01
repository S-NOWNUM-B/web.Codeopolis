import { sides, type Point, type Segment } from "./polygon";

export interface Rect {
  x: number;
  z: number;
  width: number;
  depth: number;
}

// на сколько частей делятся габариты участка при поиске места в стороне от центра
const cells = 8;

function inside([x, z]: Point, border: Segment[]) {
  let odd = false;
  // без вложенной деструктуризации: это самый частый цикл раскладки
  for (const [from, to] of border) {
    const az = from[1];
    const bz = to[1];
    if (az > z !== bz > z && x < from[0] + ((z - az) / (bz - az)) * (to[0] - from[0])) odd = !odd;
  }
  return odd;
}

// по какую сторону от прямой ab лежит точка
const turn = ([ax, az]: Point, [bx, bz]: Point, [x, z]: Point) =>
  (bx - ax) * (z - az) - (bz - az) * (x - ax);

// проверка повторяется миллионы раз, поэтому не собирает списки углов и сторон
function fits(border: Segment[], { x, z, width, depth }: Rect, angle: number) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const corner = (along: number, across: number): Point => [
    x + along * cos - across * sin,
    z + along * sin + across * cos,
  ];
  const a = corner(-width / 2, -depth / 2);
  if (!inside(a, border)) return false;
  const b = corner(width / 2, -depth / 2);
  if (!inside(b, border)) return false;
  const c = corner(width / 2, depth / 2);
  if (!inside(c, border)) return false;
  const d = corner(-width / 2, depth / 2);
  if (!inside(d, border)) return false;
  // углы внутри ещё не всё: изогнутая сторона участка может зайти между ними
  for (const [from, to] of border) {
    const sa = turn(from, to, a);
    const sb = turn(from, to, b);
    const sc = turn(from, to, c);
    const sd = turn(from, to, d);
    if (
      (sa * sb < 0 && turn(a, b, from) * turn(a, b, to) < 0) ||
      (sb * sc < 0 && turn(b, c, from) * turn(b, c, to) < 0) ||
      (sc * sd < 0 && turn(c, d, from) * turn(c, d, to) < 0) ||
      (sd * sa < 0 && turn(d, a, from) * turn(d, a, to) < 0)
    )
      return false;
  }
  return true;
}

export function fitRect(
  ground: Point[],
  [x, z]: Point,
  [wantWidth, wantDepth]: [width: number, depth: number],
  angle: number,
): Rect | null {
  const width = Math.max(1, wantWidth);
  const depth = Math.max(1, wantDepth);
  // стороны участка общие для всех проб: на десятках тысяч домов их сборка заметна
  const border = sides(ground);

  // стороны ужимаются вместе, но каждая не меньше 1: узкий участок не губит весь дом
  const shrunk = (px: number, pz: number): Rect | null => {
    const at = (t: number): Rect => ({
      x: px,
      z: pz,
      width: Math.max(1, width * t),
      depth: Math.max(1, depth * t),
    });
    if (fits(border, at(1), angle)) return at(1);
    if (!fits(border, at(0), angle)) return null;
    let low = 0;
    let high = 1;
    for (let step = 0; step < 10; step++) {
      const middle = (low + high) / 2;
      if (fits(border, at(middle), angle)) low = middle;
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
