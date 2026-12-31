// поведение города без React и WebGL: подробность, окна ближних клеток, дом под курсором
import { type Camera, Raycaster, Vector2, Vector3 } from "three";
import type { Theme } from "@/app/theme";
import type { SceneData } from "@/city/scene/build";
import { cellsFor, type Detail, detailOf, isBig } from "@/city/scene/cells";
import type { Tones } from "@/city/scene/paint";
import type { Windows } from "@/city/scene/sink";
import { cityMeshes } from "./meshes";
import { pickPlot } from "./pick";

export interface Hover {
  // номер участка: один путь бывает у нескольких домов
  plot: number;
  // место курсора на холсте
  x: number;
  y: number;
}

export interface CityEvents {
  windows: (cell: number) => Promise<Windows>;
  onHover: (hover: Hover | null) => void;
  // набор клеток показан целиком, со всеми их окнами
  onDetail?: (state: { level: Detail; cells: number; windows: number }) => void;
}

interface Stage {
  camera: Camera;
  size: { width: number; height: number };
  invalidate: () => void;
}

// клетка набора: null, пока её окна в пути
interface Held {
  windows: number | null;
}

// цель камеры всегда лежит на земле, поэтому её место и расстояние видны по одному взгляду
function gaze(camera: Camera) {
  const direction = camera.getWorldDirection(new Vector3());
  const distance = -camera.position.y / direction.y;
  const target = direction.multiplyScalar(distance).add(camera.position);
  return { distance, x: target.x, z: target.z };
}

export function cityView(scene: SceneData, stage: () => Stage, events: () => CityEvents) {
  const meshes = cityMeshes(scene);
  const big = isBig(scene.houses, scene.windows);
  const { plots } = scene.plan;
  const held = new Map<number, Held>();
  const raycaster = new Raycaster();
  const pointer = new Vector2();
  let level: Detail = "all";
  let hovered: number | null = null;

  function report() {
    let windows = 0;
    for (const item of held.values()) {
      if (item.windows === null) return;
      windows += item.windows;
    }
    events().onDetail?.({ level, cells: held.size, windows });
  }

  function request(cell: number) {
    const mark: Held = { windows: null };
    held.set(cell, mark);
    // клетка могла уйти из набора и вернуться: действует ответ только на последний запрос
    const current = () => held.get(cell) === mark;
    events()
      .windows(cell)
      .then(
        (windows) => {
          if (!current()) return;
          mark.windows = Object.values(windows).reduce((sum, { length }) => sum + length / 16, 0);
          meshes.cell(cell, windows);
          stage().invalidate();
          report();
        },
        () => {
          if (!current()) return;
          // без отметки клетка попросится снова на следующей остановке
          held.delete(cell);
          report();
        },
      );
  }

  function hover(next: Hover | null) {
    const plot = next?.plot ?? null;
    if (plot === null && hovered === null) return;
    // кадр нужен только при смене дома, а не на каждое движение мыши
    if (plot !== hovered) {
      hovered = plot;
      meshes.highlight(plot);
      stage().invalidate();
    }
    events().onHover(next);
  }

  // подробность и набор клеток по нынешнему месту камеры
  function review() {
    const { camera, size, invalidate } = stage();
    const { distance, x, z } = gaze(camera);
    level = detailOf(big, distance, size.height);
    meshes.detail(level);
    const wanted = new Set(cellsFor(level, scene.cells, x, z));
    // сначала освобождение: иначе в памяти окажутся оба набора
    for (const cell of held.keys()) {
      if (wanted.has(cell)) continue;
      held.delete(cell);
      meshes.cell(cell, null);
    }
    for (const cell of wanted) if (!held.has(cell)) request(cell);
    report();
    invalidate();
  }

  // началось управление камерой
  const start = () => hover(null);

  function point(at: { x: number; y: number } | null) {
    if (!at) {
      hover(null);
      return;
    }
    const { camera, size } = stage();
    pointer.set((at.x / size.width) * 2 - 1, 1 - (at.y / size.height) * 2);
    raycaster.setFromCamera(pointer, camera);
    const { origin, direction } = raycaster.ray;
    const plot = pickPlot(origin, direction, plots, scene.heights);
    hover(plot < 0 ? null : { plot, ...at });
  }

  function paint({ theme, tones }: { theme: Theme; tones: Tones }) {
    meshes.paint(tones, theme);
    stage().invalidate();
  }

  function close() {
    held.clear();
    meshes.dispose();
  }

  return { group: meshes.group, review, start, point, paint, close };
}
