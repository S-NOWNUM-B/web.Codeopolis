import type { Camera, Vector3 } from "three";
import { fov } from "@/city/scene/cells";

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

// ширина подписи в точках экрана, длиннее имя сокращается: одна табличка не закрывает соседние
export const widestLabel = (width: number) => Math.min(240, width * 0.45);

// Зеркальные папки (src/main и src/test) приходят полным путём, и обрезка посередине съела бы
// именно отличие. На карте остаются несовпавшие папки и конец, весь путь есть в легенде.
export function mapNames(labels: string[]) {
  const paths = labels.map((label) => label.split("/"));
  const isWhole = (parts: string[]) => parts.length > 3 && !parts.includes("…");
  const keyOf = (parts: string[]) => [parts.length, ...parts.slice(-2)].join("/");
  const twins = new Map<string, string[][]>();
  for (const parts of paths.filter(isWhole)) {
    const group = twins.get(keyOf(parts));
    if (group) group.push(parts);
    else twins.set(keyOf(parts), [parts]);
  }
  const differs = new Map(
    [...twins].map(([key, group]) => [
      key,
      group[0]!.flatMap((part, at) => (group.some((other) => other[at] !== part) ? [at] : [])),
    ]),
  );

  const shorten = (parts: string[], ends: number) => {
    const at = differs.get(keyOf(parts)) ?? [];
    if (!isWhole(parts) || at.length === 0) return parts.join("/");
    const kept = [...at, ...[...parts.keys()].slice(-ends)];
    return kept
      .map((index, order) => (order > 0 && index - kept[order - 1]! > 1 ? "…/" : "") + parts[index])
      .join("/");
  };
  // чем больше отличий, тем меньше места на конец пути; при совпадении имён остаётся больше
  let names = paths.map((parts) =>
    shorten(parts, (differs.get(keyOf(parts)) ?? []).length > 1 ? 1 : 2),
  );
  for (const wider of [
    (parts: string[]) => shorten(parts, 2),
    (parts: string[]) => parts.join("/"),
  ]) {
    const uses = new Map<string, number>();
    for (const name of names) uses.set(name, (uses.get(name) ?? 0) + 1);
    names = names.map((name, index) => (uses.get(name) === 1 ? name : wider(paths[index]!)));
  }
  return names;
}

// убирает середину: начало и конец пути говорят о папке больше
export function fitText(text: string, limit: number, measure: (text: string) => number) {
  if (measure(text) <= limit) return text;
  const letters = Array.from(text);
  const cut = (kept: number) => {
    const head = Math.floor(kept * 0.4);
    return `${letters.slice(0, head).join("")}…${letters.slice(letters.length - kept + head).join("")}`;
  };
  let kept = letters.length - 1;
  while (kept > 1 && measure(cut(kept)) > limit) kept--;
  return cut(kept);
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
