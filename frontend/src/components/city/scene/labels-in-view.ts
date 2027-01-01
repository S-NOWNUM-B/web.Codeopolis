// какие районы подписать: крупнейшие из тех, что сейчас в кадре
import { type Camera, Vector3 } from "three";
import type { SceneData } from "@/city/scene/build";

type Labels = SceneData["plan"]["labels"];

// число стоящих домов по номеру района
export function districtSizes({ plan, states }: SceneData): number[] {
  const sizes: number[] = [];
  plan.plots.forEach(({ district }, index) => {
    if (states.floors[index]) sizes[district] = (sizes[district] ?? 0) + 1;
  });
  return sizes;
}

const point = new Vector3();

// матрицы камеры должны быть свежими
export function labelsInView(labels: Labels, sizes: number[], camera: Camera, limit = 24): Labels {
  return labels
    .filter(({ x, y, z }) => {
      point.set(x, y, z).project(camera);
      return Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z)) <= 1;
    })
    .toSorted((a, b) => (sizes[b.district] ?? 0) - (sizes[a.district] ?? 0))
    .slice(0, limit);
}
