import type { Camera, Vector3 } from "three";
import { fov } from "./camera";

// холст подписи и кегль в нём: из их отношения получается кегль на экране
export const plate = { height: 72, font: 34 };
const smallestText = 11;

// сколько пикселей в единице масштаба спрайта, который не уменьшается с расстоянием
export const spritePixels = (height: number) => height / (2 * Math.tan((fov * Math.PI) / 360));

// высота подписи в долях кадра: на высоком узком доля меньше, но текст не мельче 11px
export function labelSize(width: number, height: number) {
  const preferred = 0.018 * Math.max(0.6, Math.min(1, width / height));
  return Math.max(preferred, (smallestText * plate.height) / plate.font / spritePixels(height));
}

// середина и размеры подписи на экране
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

// список идёт от крупных районов: прячется та подпись, что налезает на уже показанную
export function keepApart(boxes: Box[]) {
  const shown: Box[] = [];
  return boxes.map((box) => {
    const free = shown.every(
      (other) =>
        Math.abs(box.x - other.x) * 2 >= box.width + other.width ||
        Math.abs(box.y - other.y) * 2 >= box.height + other.height,
    );
    if (free) shown.push(box);
    return free;
  });
}

// какие подписи показать: спрайты идут в порядке важности
export function visibleLabels(
  sprites: ReadonlyArray<{ position: Vector3; scale: Vector3 }>,
  camera: Camera,
  width: number,
  height: number,
) {
  const pixels = spritePixels(height);
  return keepApart(
    sprites.map(({ position, scale }) => {
      const point = position.clone().project(camera);
      return {
        x: (point.x * width) / 2,
        y: (point.y * height) / 2,
        width: scale.x * pixels,
        height: scale.y * pixels,
      };
    }),
  );
}
