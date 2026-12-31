// приёмник деталей города: дома пишут в координатах участка, наружу выходят массивы экземпляров
import type { Plot } from "../layout/plan";

// каждая форма занимает ящик [-0.5, 0.5] × [0, 1] × [-0.5, 0.5], поэтому размеры это габариты детали
export const shapes = [
  "box",
  "cylinder",
  "column",
  "mast",
  "cone",
  "pyramid",
  "dome",
  "vault",
  "gable",
  "ring",
  "rim",
  "litBox",
  "litPyramid",
  "smallBox",
  "smallCylinder",
] as const;
export type Shape = (typeof shapes)[number];

export const roles = [
  "wall",
  "roof",
  "stone",
  "dome",
  "glass",
  "lit",
  "trim",
  "field",
  "trunk",
  "leaf1",
  "leaf2",
  "leaf3",
  "leaf4",
  "road",
  "lane",
  "base",
  "block",
  "park",
  "lawn",
] as const;
export type Role = (typeof roles)[number];

export type Glow = "glass" | "lit" | "evening";

export interface Sink {
  // доли 0..1
  tint(wallHue: number, wallLight: number, roofHue: number): void;
  // координаты участка, y это низ
  put(
    shape: Shape,
    role: Role,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    turn?: number,
  ): void;
  // y это низ
  window(glow: Glow, x: number, y: number, z: number, w: number, h: number, turn: number): void;
}

export interface Instances {
  // матрицы по 16 чисел, по столбцам
  matrix: Float32Array;
  // по 4 байта: номер роли, район или 255, две доли разброса
  paint: Uint8Array;
  plot: Uint32Array;
}

export type Windows = Record<Glow, Float32Array>;

interface Draft {
  matrix: number[];
  paint: number[];
  plot: number[];
}

export interface Collector extends Sink {
  begin(index: number, plot: Plot): void;
  // верх и число окон текущего дома, высота считается от участка
  height(): number;
  windows(): number;
  result(): Record<Shape, Instances>;
  // пусто без options.windows
  windowResult(): Windows;
}

const byte = (part: number) => Math.round(part * 255);

export function collector(options: { windows?: boolean } = {}): Collector {
  const drafts = Object.fromEntries(
    shapes.map((shape): [Shape, Draft] => [shape, { matrix: [], paint: [], plot: [] }]),
  ) as Record<Shape, Draft>;
  const panes: Record<Glow, number[]> = { glass: [], lit: [], evening: [] };

  let index = 0;
  let district = 255;
  let origin = { x: 0, y: 0, z: 0, angle: 0, cos: 1, sin: 0 };
  let tints = { wall: [0, 0], roof: [0, 0] };
  let top = 0;
  let count = 0;

  // участок повёрнут на -angle вокруг оси y и сдвинут на своё место
  function place(
    into: number[],
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    turn: number,
  ) {
    const { cos, sin, angle } = origin;
    const c = Math.cos(turn - angle);
    const s = Math.sin(turn - angle);
    into.push(c * w, 0, -s * w, 0, 0, h, 0, 0, s * d, 0, c * d, 0);
    into.push(origin.x + x * cos - z * sin, origin.y + y, origin.z + x * sin + z * cos, 1);
  }

  return {
    begin(plotIndex, plot) {
      index = plotIndex;
      district = plot.district % 12;
      const { x, y, z, angle } = plot;
      origin = { x, y, z, angle, cos: Math.cos(angle), sin: Math.sin(angle) };
      tints = { wall: [0, 0], roof: [0, 0] };
      top = 0;
      count = 0;
    },
    tint(wallHue, wallLight, roofHue) {
      tints = { wall: [byte(wallHue), byte(wallLight)], roof: [byte(roofHue), 0] };
    },
    put(shape, role, x, y, z, w, h, d, turn = 0) {
      const draft = drafts[shape];
      place(draft.matrix, x, y, z, w, h, d, turn);
      const [a = 0, b = 0] = role === "wall" || role === "roof" ? tints[role] : [];
      draft.paint.push(roles.indexOf(role), district, a, b);
      draft.plot.push(index);
      top = Math.max(top, y + h);
    },
    window(glow, x, y, z, w, h, turn) {
      // окна считаются и без матриц: по их числу город признаётся большим
      count++;
      top = Math.max(top, y + h);
      if (options.windows) place(panes[glow], x, y, z, w, h, 1, turn);
    },
    height: () => top,
    windows: () => count,
    result: () =>
      Object.fromEntries(
        shapes.map((shape): [Shape, Instances] => {
          const { matrix, paint, plot } = drafts[shape];
          return [
            shape,
            {
              matrix: Float32Array.from(matrix),
              paint: Uint8Array.from(paint),
              plot: Uint32Array.from(plot),
            },
          ];
        }),
      ) as Record<Shape, Instances>,
    windowResult: () => ({
      glass: Float32Array.from(panes.glass),
      lit: Float32Array.from(panes.lit),
      evening: Float32Array.from(panes.evening),
    }),
  };
}
