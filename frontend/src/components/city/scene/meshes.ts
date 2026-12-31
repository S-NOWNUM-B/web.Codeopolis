// всё, что видно в городе, кроме подписей и света; без React и WebGL, поэтому проверяется в Node
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Path,
  PlaneGeometry,
  Shape as Outline,
  SphereGeometry,
} from "three";
import type { Theme } from "@/app/theme";
import type { SceneData } from "@/city/scene/build";
import type { Detail } from "@/city/scene/cells";
import { paintColor, type Tones } from "@/city/scene/paint";
import { shapes, type Glow, type Instances, type Shape, type Windows } from "@/city/scene/sink";

const { PI } = Math;

// число граней кратно четырём: иначе круг не дотягивается до сторон ящика
const round = (top: number, bottom: number, sides: number, open = false) =>
  new CylinderGeometry(top, bottom, 1, sides, 1, open).translate(0, 0.5, 0);

// двускатная крыша, конёк вдоль x
function gable() {
  const [l, r, f, b] = [-0.5, 0.5, 0.5, -0.5];
  const faces = [
    [l, 0, f, r, 0, f, r, 1, 0],
    [l, 0, f, r, 1, 0, l, 1, 0],
    [r, 0, b, l, 0, b, l, 1, 0],
    [r, 0, b, l, 1, 0, r, 1, 0],
    [l, 0, b, l, 0, f, l, 1, 0],
    [r, 0, f, r, 0, b, r, 1, 0],
  ];
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(faces.flat(), 3));
  geometry.computeVertexNormals();
  return geometry;
}

// толщина это доля поперечника: кольцо растягивается вместе с участком
function ring(thickness: number) {
  const outline = new Outline();
  outline.absellipse(0, 0, 0.5, 0.5, 0, PI * 2, false, 0);
  const hole = new Path();
  hole.absellipse(0, 0, 0.5 - thickness, 0.5 - thickness, 0, PI * 2, false, 0);
  outline.holes.push(hole);
  return new ExtrudeGeometry(outline, {
    depth: 1,
    bevelEnabled: false,
    curveSegments: 28,
  }).rotateX(-PI / 2);
}

const box = () => new BoxGeometry().translate(0, 0.5, 0);
const pyramid = () =>
  new CylinderGeometry(0, Math.SQRT1_2, 1, 4).rotateY(PI / 4).translate(0, 0.5, 0);

type Unit = Shape | keyof SceneData["trees"] | "pane";

const units: Record<Unit, () => BufferGeometry> = {
  box,
  cylinder: () => round(0.5, 0.5, 24),
  column: () => round(0.415, 0.5, 8),
  mast: () => round(0.31, 0.5, 8),
  cone: () => round(0, 0.5, 16),
  pyramid,
  dome: () => new SphereGeometry(0.5, 20, 8, 0, PI * 2, 0, PI / 2).scale(1, 2, 1),
  vault: () =>
    new CylinderGeometry(0.5, 0.5, 1, 14, 1, false, 0, PI).rotateZ(PI / 2).scale(1, 2, 1),
  gable,
  ring: () => ring(0.08),
  rim: () => ring(0.11),
  litBox: box,
  litPyramid: pyramid,
  smallBox: box,
  smallCylinder: () => round(0.5, 0.5, 8),
  // деревьев до 40 000, а их торцы камере сверху не видны
  trunk: () => round(1 / 3, 0.5, 5, true),
  crownCone: () => round(0, 0.5, 7, true),
  crownBall: () => new IcosahedronGeometry(0.5, 0).translate(0, 0.5, 0),
  pane: () => new PlaneGeometry().translate(0, 0.5, 0),
};

export const unitGeometry = (shape: Unit): BufferGeometry => units[shape]();

const small: readonly Shape[] = ["smallBox", "smallCylinder"];
const lit: readonly Shape[] = ["litBox", "litPyramid"];
const glows = ["glass", "lit", "evening"] as const;

const white = new Color(1, 1, 1);
const color = new Color();

// раскрашивает отрезок и выгружает в видеокарту только его
function tint(
  into: BufferAttribute,
  paint: Uint8Array,
  tones: Tones,
  light = 0,
  from = 0,
  to = into.count,
) {
  const keys = new Uint32Array(paint.buffer, paint.byteOffset, into.count);
  let last: number | undefined;
  for (let index = from; index < to; index++) {
    const key = keys[index];
    // соседние вершины и детали чаще всего одной краски, а пересчёт оттенка дорогой
    if (key !== last) paintColor(paint, index, tones, color).lerp(white, light);
    last = key;
    into.setXYZ(index, color.r, color.g, color.b);
  }
  into.addUpdateRange(from * 3, (to - from) * 3);
  into.needsUpdate = true;
}

// участки в массиве идут по возрастанию, поэтому детали дома лежат подряд и ищутся делением пополам
function rangeOf(plots: Uint32Array, plot: number): [from: number, to: number] {
  let low = 0;
  let high = plots.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((plots[middle] ?? 0) < plot) low = middle + 1;
    else high = middle;
  }
  let end = low;
  while (plots[end] === plot) end++;
  return [low, end];
}

function instanced(geometry: BufferGeometry, material: Material, matrix: Float32Array) {
  // нулевое число экземпляров: иначе конструктор завёл бы свой массив матриц
  const mesh = new InstancedMesh(geometry, material, 0);
  mesh.instanceMatrix = new InstancedBufferAttribute(matrix, 16);
  mesh.count = matrix.length / 16;
  mesh.computeBoundingSphere();
  mesh.receiveShadow = true;
  // дом под курсором ищется по участкам
  mesh.raycast = () => {};
  return mesh;
}

export function cityMeshes(scene: SceneData) {
  // тень считается и по лицевым граням: по одним задним у основания стен оставался бы просвет
  const shaded = { shadowSide: DoubleSide };
  const soil = new MeshLambertMaterial({ ...shaded, vertexColors: true });
  const solid = new MeshLambertMaterial(shaded);
  const shining = new MeshBasicMaterial({ ...shaded, toneMapped: false });
  // у окон нет цвета экземпляра: на сотнях тысяч он стоил бы лишних мегабайт
  const glass = new MeshLambertMaterial();
  const glowing = new MeshBasicMaterial({ toneMapped: false });
  const pane = unitGeometry("pane");

  const group = new Group();
  const panes = new Group();
  const cells = new Map<number, Array<[Glow, InstancedMesh]>>();
  let night = false;
  let tones: Tones | undefined;
  let highlighted: number | null = null;

  const { position, normal, index, paint: soilPaint } = scene.ground;
  const ground = new Mesh(new BufferGeometry(), soil);
  ground.geometry.setAttribute("position", new BufferAttribute(position, 3));
  ground.geometry.setAttribute("normal", new BufferAttribute(normal, 3, true));
  const soilColor = new BufferAttribute(new Uint16Array(position.length), 3, true);
  ground.geometry.setAttribute("color", soilColor);
  ground.geometry.setIndex(new BufferAttribute(index, 1));
  ground.castShadow = true;
  ground.receiveShadow = true;
  ground.raycast = () => {};
  group.add(ground, panes);

  function add(unit: Unit, { matrix, paint, plot }: Instances, material: Material, shadow = true) {
    if (plot.length === 0) return [];
    const mesh = instanced(unitGeometry(unit), material, matrix);
    const colors = new InstancedBufferAttribute(new Float32Array(plot.length * 3), 3);
    mesh.instanceColor = colors;
    mesh.castShadow = shadow;
    group.add(mesh);
    return [{ mesh, colors, paint, plot }];
  }
  const forms = shapes
    .filter((shape) => !small.includes(shape))
    .flatMap((shape) => add(shape, scene.forms[shape], lit.includes(shape) ? shining : solid));
  const details = small.flatMap((shape) => add(shape, scene.forms[shape], solid, false));
  const trees = (["trunk", "crownCone", "crownBall"] as const).flatMap((part) =>
    add(part, scene.trees[part], solid),
  );
  const houses = [...forms, ...details];

  const glaze = (glow: Glow) => (glow === "lit" || (glow === "evening" && night) ? glowing : glass);

  // light: доля белого, 0 возвращает дому свой цвет
  function shade(plot: number, light: number) {
    if (!tones) return;
    for (const { colors, paint, plot: plots } of houses) {
      const [from, to] = rangeOf(plots, plot);
      if (from < to) tint(colors, paint, tones, light, from, to);
    }
  }

  function clear(at: number) {
    for (const [, mesh] of cells.get(at) ?? []) {
      panes.remove(mesh);
      mesh.dispose();
    }
    cells.delete(at);
  }

  function detail(level: Detail) {
    const visible = level !== "far";
    panes.visible = visible;
    for (const { mesh } of [...details, ...trees]) mesh.visible = visible;
  }

  // null освобождает клетку
  function cell(at: number, windows: Windows | null) {
    clear(at);
    if (!windows) return;
    const meshes = glows
      .filter((glow) => windows[glow].length > 0)
      .map((glow): [Glow, InstancedMesh] => [glow, instanced(pane, glaze(glow), windows[glow])]);
    for (const [, mesh] of meshes) panes.add(mesh);
    cells.set(at, meshes);
  }

  function paint(next: Tones, theme: Theme) {
    tones = next;
    night = theme === "dark";
    tint(soilColor, soilPaint, next);
    for (const { colors, paint } of [...houses, ...trees]) tint(colors, paint, next);
    if (highlighted !== null) shade(highlighted, 0.28);
    glass.color.copy(next.roles.glass);
    glowing.color.copy(next.roles.lit);
    for (const meshes of cells.values())
      for (const [glow, mesh] of meshes) mesh.material = glaze(glow);
  }

  function highlight(plot: number | null) {
    if (highlighted !== null) shade(highlighted, 0);
    highlighted = plot;
    if (plot !== null) shade(plot, 0.28);
  }

  function dispose() {
    for (const at of cells.keys()) clear(at);
    for (const { mesh } of [...houses, ...trees]) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
    ground.geometry.dispose();
    pane.dispose();
    for (const material of [soil, solid, shining, glass, glowing]) material.dispose();
  }

  return { group, detail, cell, paint, highlight, dispose };
}
