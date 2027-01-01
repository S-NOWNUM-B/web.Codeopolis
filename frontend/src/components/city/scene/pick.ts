// дом под курсором ищется по участкам плана: перебирать детали домов на каждое движение мыши дорого
import { Box3, Ray, Vector3 } from "three";
import type { Plot } from "@/city/layout/plan";

const ray = new Ray();
const box = new Box3();
const hit = new Vector3();

// номер участка ближайшего дома или -1; heights без высоты самого участка, у газона 0
export function pickPlot(
  origin: Vector3,
  direction: Vector3,
  plots: Plot[],
  heights: Float32Array,
): number {
  let best = Infinity;
  let found = -1;
  plots.forEach((plot, index) => {
    const height = heights[index] ?? 0;
    if (height === 0) return;
    const { x, y, z, width, depth, angle } = plot;
    const dx = origin.x - x;
    const dy = origin.y - y;
    const dz = origin.z - z;
    // промах мимо шара вокруг дома отсеивает почти всех без поворота в координаты участка
    const up = dy - height / 2;
    const along = dx * direction.x + up * direction.y + dz * direction.z;
    const reach = (width * width + depth * depth + height * height) / 4;
    if (dx * dx + up * up + dz * dz - along * along > reach) return;

    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    ray.origin.set(dx * cos + dz * sin, dy, dz * cos - dx * sin);
    ray.direction.set(
      direction.x * cos + direction.z * sin,
      direction.y,
      direction.z * cos - direction.x * sin,
    );
    box.min.set(-width / 2, 0, -depth / 2);
    box.max.set(width / 2, height, depth / 2);
    // стены дома, внутри которого стоит камера, на экране не видны
    if (box.containsPoint(ray.origin) || !ray.intersectBox(box, hit)) return;
    const distance = hit.distanceTo(ray.origin);
    if (distance >= best) return;
    best = distance;
    found = index;
  });
  return found;
}
