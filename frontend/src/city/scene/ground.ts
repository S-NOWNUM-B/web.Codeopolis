// земля, дороги и деревья одними массивами; формы перенесены из мока сцены
import { ShapeUtils, Vector2 } from "three";
import type { Plan, Road, Surface } from "../layout/plan";
import type { Point } from "../layout/polygon";
import { seeded } from "../layout/random";
import { roles, type Instances, type Role } from "./sink";

export interface Ground {
  position: Float32Array;
  normal: Int8Array;
  index: Uint32Array;
  paint: Uint8Array;
}

type Vec = [number, number, number];

const up: Vec = [0, 127, 0];
const noDistrict = 255;

function mesh() {
  const position: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  const paint: number[] = [];

  const vertex = ([x, y, z]: Vec, facing: Vec, role: Role, district = noDistrict) => {
    // сразу с точностью Float32: иначе округление перевернёт узкий треугольник после выбора стороны
    position.push(Math.fround(x), Math.fround(y), Math.fround(z));
    normal.push(...facing);
    paint.push(roles.indexOf(role), district, 0, 0);
    return position.length / 3 - 1;
  };

  // горизонтальный треугольник всегда лицом вверх, в каком бы порядке ни пришли вершины
  const flat = (a: number, b: number, c: number) => {
    const x = (at: number) => position[at * 3] ?? 0;
    const z = (at: number) => position[at * 3 + 2] ?? 0;
    const facing = (z(b) - z(a)) * (x(c) - x(a)) - (x(b) - x(a)) * (z(c) - z(a));
    index.push(a, facing < 0 ? c : b, facing < 0 ? b : c);
  };

  return {
    vertex,
    flat,
    quad: (a: number, b: number, c: number, d: number) => index.push(a, b, c, a, c, d),
    result: (): Ground => ({
      position: Float32Array.from(position),
      normal: Int8Array.from(normal),
      index: Uint32Array.from(index),
      paint: Uint8Array.from(paint),
    }),
  };
}

type Mesh = ReturnType<typeof mesh>;

// крышка и стены; дна не видно ни с одной точки камеры
function slab(into: Mesh, { points, bottom, top, ground, district }: Surface) {
  const contour = points.map(([x, z]) => new Vector2(x, z));
  // заодно убирает из контура повтор первой точки
  const faces = ShapeUtils.triangulateShape(contour, []);
  const own = ground === "block" && district !== undefined ? district % 12 : noDistrict;

  const roof = contour.map(({ x, y }) => into.vertex([x, top, y], up, ground, own));
  for (const [a = 0, b = 0, c = 0] of faces) into.flat(roof[a] ?? 0, roof[b] ?? 0, roof[c] ?? 0);

  const outline = ShapeUtils.area(contour) > 0 ? contour : contour.toReversed();
  outline.forEach((from, at) => {
    const to = outline[(at + 1) % outline.length] ?? from;
    const length = from.distanceTo(to);
    if (length === 0) return;
    const facing: Vec = [
      Math.round(((to.y - from.y) / length) * 127),
      0,
      Math.round(((from.x - to.x) / length) * 127),
    ];
    const corner = ({ x, y }: Vector2, height: number) =>
      into.vertex([x, height, y], facing, ground, own);
    into.quad(corner(from, bottom), corner(from, top), corner(to, top), corner(to, bottom));
  });
}

function ribbon(into: Mesh, points: Road["points"], width: number, role: Role, lift: number) {
  const sides = points.map(([x, y, z], at) => {
    const [ax, , az] = points[at - 1] ?? [x, y, z];
    const [bx, , bz] = points[at + 1] ?? [x, y, z];
    const length = Math.hypot(bx - ax, bz - az) || 1;
    const nx = (-(bz - az) / length) * (width / 2);
    const nz = ((bx - ax) / length) * (width / 2);
    return [
      into.vertex([x + nx, y + lift, z + nz], up, role),
      into.vertex([x - nx, y + lift, z - nz], up, role),
    ] as const;
  });
  sides.slice(1).forEach(([left, right], at) => {
    const [a, b] = sides[at] ?? [left, right];
    into.flat(a, left, b);
    into.flat(b, left, right);
  });
}

// укорачивает ломаную с двух концов на заданную длину
function shortened(points: Road["points"], [head, tail]: [number, number]): Road["points"] {
  const cut = (line: Road["points"], length: number): Road["points"] => {
    let left = length;
    for (let at = 1; at < line.length; at++) {
      const [ax, ay, az] = line[at - 1] ?? [0, 0, 0];
      const [bx, by, bz] = line[at] ?? [0, 0, 0];
      const size = Math.hypot(bx - ax, bz - az);
      if (size > left) {
        const t = left / size;
        const from: Vec = [ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t];
        return [from, ...line.slice(at)];
      }
      left -= size;
    }
    return [];
  };
  return cut(cut(points, head).toReversed(), tail);
}

const circle = Array.from({ length: 16 }, (_, at): Point => {
  const angle = (at / 16) * Math.PI * 2;
  return [Math.cos(angle), Math.sin(angle)];
});

export function groundOf(plan: Plan): Ground {
  const into = mesh();
  for (const surface of plan.surfaces) slab(into, surface);

  for (const road of plan.roads) {
    ribbon(into, road.points, road.width, "road", 0.012);
    const line = road.trim ? shortened(road.points, road.trim) : road.points;
    if (line.length > 1) ribbon(into, line, 0.09, "lane", 0.03);
  }
  // круг на стыке закрывает клинья между концами полос
  for (const { x, y, z, radius } of plan.junctions) {
    const middle = into.vertex([x, y + 0.016, z], up, "road");
    const rim = circle.map(([cx, cz]) =>
      into.vertex([x + cx * radius, y + 0.016, z + cz * radius], up, "road"),
    );
    rim.forEach((from, at) => into.flat(middle, from, rim[(at + 1) % rim.length] ?? from));
  }

  return into.result();
}

const mostTrees = 40_000;
// дерево стоит не на участке дома: такого номера участка нет
const noPlot = 0xffffffff;
const leaves = ["leaf1", "leaf2", "leaf3", "leaf4"] as const;

export function treesOf(
  plan: Plan,
  seed: string,
): Record<"trunk" | "crownCone" | "crownBall", Instances> {
  const drafts = {
    trunk: { matrix: [] as number[], paint: [] as number[] },
    crownCone: { matrix: [] as number[], paint: [] as number[] },
    crownBall: { matrix: [] as number[], paint: [] as number[] },
  };
  const put = (
    part: keyof typeof drafts,
    role: Role,
    [x, y, z]: Vec,
    width: number,
    height: number,
  ) => {
    drafts[part].matrix.push(width, 0, 0, 0, 0, height, 0, 0, 0, 0, width, 0, x, y, z, 1);
    drafts[part].paint.push(roles.indexOf(role), noDistrict, 0, 0);
  };

  const thin = seeded(seed, "thin");
  const random = seeded(seed, "trees");
  let need = Math.min(mostTrees, plan.trees.length);
  plan.trees.forEach(({ x, y, z, size }, at) => {
    // выборка ровно need из оставшихся: редеет весь город, а не хвост списка
    if (thin() * (plan.trees.length - at) >= need) return;
    need--;
    const leaf = leaves[Math.floor(random() * leaves.length)] ?? "leaf1";
    put("trunk", "trunk", [x, y, z], 0.18, size * 0.5);
    if (random() < 0.3) put("crownCone", leaf, [x, y + size * 0.35, z], size * 0.84, size * 1.3);
    else put("crownBall", leaf, [x, y + size * 0.34, z], size * 0.92, size * 0.92);
  });

  const instances = ({ matrix, paint }: (typeof drafts)["trunk"]): Instances => ({
    matrix: Float32Array.from(matrix),
    paint: Uint8Array.from(paint),
    plot: new Uint32Array(paint.length / 4).fill(noPlot),
  });
  return {
    trunk: instances(drafts.trunk),
    crownCone: instances(drafts.crownCone),
    crownBall: instances(drafts.crownBall),
  };
}
