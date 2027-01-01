import type { Footprint } from "../footprints";
import type { Point } from "./polygon";
import { between, type Random } from "./random";

export type Ground = "base" | "block" | "park";

export interface Surface {
  points: Point[];
  bottom: number;
  top: number;
  ground: Ground;
  district?: number;
}

export interface Road {
  points: Array<[x: number, y: number, z: number]>;
  width: number;
  // на сколько разметка не доходит до начала и конца, чтобы не пересекаться на перекрёстке
  trim?: [start: number, end: number];
}

export interface Plot extends Footprint {
  x: number;
  y: number;
  z: number;
  width: number;
  depth: number;
  angle: number;
}

export interface Tree {
  x: number;
  y: number;
  z: number;
  size: number;
}

export interface Plan {
  surfaces: Surface[];
  roads: Road[];
  junctions: Array<{ x: number; y: number; z: number; radius: number }>;
  plots: Plot[];
  trees: Tree[];
  labels: Array<{ text: string; district: number; x: number; y: number; z: number }>;
  radius: number;
}

export const emptyPlan = (): Plan => ({
  surfaces: [],
  roads: [],
  junctions: [],
  plots: [],
  trees: [],
  labels: [],
  radius: 0,
});

export function grove(random: Random, [x, z]: Point, radius: number, y: number, count: number) {
  return Array.from({ length: count }, (): Tree => {
    const angle = random() * Math.PI * 2;
    const distance = Math.sqrt(random()) * radius;
    return {
      x: x + Math.cos(angle) * distance,
      y,
      z: z + Math.sin(angle) * distance,
      size: between(random, 0.55, 1.15),
    };
  });
}
