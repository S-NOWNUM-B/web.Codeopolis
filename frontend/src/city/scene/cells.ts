// клетки города: вблизи большого города окна строятся только у ближних
import type { Plot } from "../layout/plan";

export interface Cell {
  plots: Uint32Array;
  x: number;
  z: number;
  houses: number;
  windows: number;
}

export const bigCity = { houses: 5000, windows: 500_000 };
export const nearLimit = { cells: 8, houses: 5000, windows: 340_000 };
export const isBig = (houses: number, windows: number) =>
  houses > bigCity.houses || windows > bigCity.windows;

const largest = 1200;

export function cellsOf(plots: Plot[], floors: Uint8Array, windows: Uint32Array): Cell[] {
  const x = (index: number) => plots[index]?.x ?? 0;
  const z = (index: number) => plots[index]?.z ?? 0;
  const cells: Cell[] = [];

  function split(members: number[]) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    let lit = 0;
    for (const index of members) {
      minX = Math.min(minX, x(index));
      maxX = Math.max(maxX, x(index));
      minZ = Math.min(minZ, z(index));
      maxZ = Math.max(maxZ, z(index));
      lit += windows[index] ?? 0;
    }
    // клетка тяжелее предела окон вблизи не поместилась бы в выборку даже одна
    if (members.length > 1 && (members.length > largest || lit > nearLimit.windows)) {
      const along = maxX - minX >= maxZ - minZ ? x : z;
      const sorted = members.toSorted((a, b) => along(a) - along(b) || a - b);
      const half = sorted.length >> 1;
      split(sorted.slice(0, half));
      split(sorted.slice(half));
      return;
    }
    cells.push({
      plots: Uint32Array.from(members),
      x: (minX + maxX) / 2,
      z: (minZ + maxZ) / 2,
      houses: members.length,
      windows: lit,
    });
  }

  const standing = plots.flatMap((_, index) => (floors[index] ? [index] : []));
  if (standing.length > 0) split(standing);
  return cells;
}

export function nearCells(cells: Cell[], x: number, z: number): number[] {
  const away = cells.map((cell) => Math.hypot(cell.x - x, cell.z - z));
  const order = [...cells.keys()].sort((a, b) => (away[a] ?? 0) - (away[b] ?? 0) || a - b);
  const chosen: number[] = [];
  let houses = 0;
  let windows = 0;
  for (const index of order) {
    houses += cells[index]?.houses ?? 0;
    windows += cells[index]?.windows ?? 0;
    if (
      chosen.length === nearLimit.cells ||
      houses > nearLimit.houses ||
      windows > nearLimit.windows
    )
      break;
    chosen.push(index);
  }
  return chosen;
}

// all: обычный город целиком; near и far: большой город вблизи и издали
export type Detail = "all" | "near" | "far";

// угол обзора камеры по вертикали: по нему считаются размеры окон и подписей на экране
export const fov = 32;

// окно шириной 0,24 на экране в CSS-пикселях
export const windowPixels = (distance: number, height: number) =>
  (0.24 * height) / (2 * distance * Math.tan((fov * Math.PI) / 360));

export function detailOf(big: boolean, distance: number, height: number): Detail {
  if (!big) return "all";
  return windowPixels(distance, height) >= 2 ? "near" : "far";
}

export function cellsFor(level: Detail, cells: Cell[], x: number, z: number): number[] {
  if (level === "far") return [];
  return level === "all" ? [...cells.keys()] : nearCells(cells, x, z);
}
