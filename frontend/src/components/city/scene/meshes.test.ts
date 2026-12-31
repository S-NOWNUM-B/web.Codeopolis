// @vitest-environment node
import {
  Box3,
  Color,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  type Object3D,
  Vector3,
} from "three";
import { describe, expect, it, vi } from "vite-plus/test";
import { cityOf, file, flatTones, gone, measureCity, repoCity, synthetic } from "@/city/fixtures";
import { buildScene } from "@/city/scene/build";
import { cellsFor, type Detail } from "@/city/scene/cells";
import { shapes, type Windows } from "@/city/scene/sink";
import { cityMeshes, unitGeometry } from "./meshes";

const name = "owner/measure";
const slow = { timeout: 60_000 };
const red = flatTones("#803020");
const blue = flatTones("#203080");

function visible(group: Object3D) {
  const found: Mesh[] = [];
  group.traverseVisible((object) => {
    if (object instanceof Mesh) found.push(object);
  });
  return found;
}

// сетка узнаётся по своему массиву матриц
function meshOf(group: Object3D, matrix: Float32Array) {
  let found: InstancedMesh | undefined;
  group.traverse((object) => {
    if (object instanceof InstancedMesh && object.instanceMatrix.array === matrix) found = object;
  });
  if (!found) throw new Error("сетки с такими матрицами нет");
  return found;
}

const colorAt = (mesh: InstancedMesh, index: number) => {
  const color = new Color();
  mesh.getColorAt(index, color);
  return color;
};

const materialOf = (group: Object3D, matrix: Float32Array) =>
  meshOf(group, matrix).material as MeshBasicMaterial | MeshLambertMaterial;

const pane = (x: number) => Float32Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1]);
const windowsAt = (x: number): Windows => ({
  glass: pane(x),
  lit: pane(x + 1),
  evening: pane(x + 2),
});

describe("единичные формы", () => {
  it.each([...shapes, "pane" as const])("%s занимает свой ящик", (shape) => {
    const box = new Box3().setFromBufferAttribute(
      unitGeometry(shape).getAttribute("position") as never,
    );
    const depth = shape === "pane" ? 0 : 0.5;

    expect(box.min.distanceTo(new Vector3(-0.5, 0, -depth))).toBeLessThan(1e-6);
    expect(box.max.distanceTo(new Vector3(0.5, 1, depth))).toBeLessThan(1e-6);
  });

  it("окно смотрит вдоль +z", () => {
    const normal = unitGeometry("pane").getAttribute("normal");

    expect([normal.getX(0), normal.getY(0), normal.getZ(0)]).toEqual([0, 0, 1]);
  });

  // у односторонних материалов вывернутая грань пропала бы с экрана
  // открытое основание лежит в плоскости y = 0 и на объём не влияет
  it.each([...shapes, "trunk" as const, "crownCone" as const, "crownBall" as const])(
    "%s повёрнут гранями наружу",
    (shape) => {
      const geometry = unitGeometry(shape);
      const { index } = geometry;
      const position = geometry.getAttribute("position");
      const point = (at: number) =>
        new Vector3().fromBufferAttribute(position, index?.getX(at) ?? at);
      let volume = 0;
      for (let at = 0; at < (index ?? position).count; at += 3)
        volume += point(at).dot(point(at + 1).cross(point(at + 2))) / 6;

      expect(volume).toBeGreaterThan(0.05);
    },
  );
});

describe("сетки города", () => {
  const { scene, windowsOf } = buildScene(repoCity, name);

  it("матрица сетки это тот же массив, что пришёл из воркера", () => {
    const { group, cell } = cityMeshes(scene);
    const windows = windowsOf(0);
    cell(0, windows);

    const filled = [...Object.values(scene.forms), ...Object.values(scene.trees)].filter(
      ({ plot }) => plot.length > 0,
    );
    for (const { matrix, plot } of filled) expect(meshOf(group, matrix).count).toBe(plot.length);
    expect(meshOf(group, windows.glass).count).toBe(windows.glass.length / 16);
    for (const mesh of visible(group).filter((item) => item instanceof InstancedMesh))
      expect(mesh.boundingSphere).not.toBeNull();
  });

  it("тени бросает всё, кроме окон и мелких деталей", () => {
    // здесь есть недавно изменённые тесты, а значит и горящие лампы
    const { scene, windowsOf } = buildScene(synthetic(100), name);
    const { group, cell } = cityMeshes(scene);
    const windows = windowsOf(0);
    cell(0, windows);
    const { box, litBox, smallBox } = scene.forms;

    expect(meshOf(group, box.matrix).castShadow).toBe(true);
    expect(meshOf(group, litBox.matrix).castShadow).toBe(true);
    expect(meshOf(group, scene.trees.trunk.matrix).castShadow).toBe(true);
    expect(meshOf(group, smallBox.matrix).castShadow).toBe(false);
    expect(meshOf(group, windows.glass).castShadow).toBe(false);
  });

  it("издали нет окон, деревьев и мелочей, вблизи они есть", () => {
    const { group, cell, detail } = cityMeshes(scene);
    const windows = windowsOf(0);
    cell(0, windows);
    const fine = [
      scene.forms.smallBox.matrix,
      scene.forms.smallCylinder.matrix,
      scene.trees.trunk.matrix,
      windows.glass,
    ].map((matrix) => meshOf(group, matrix));

    detail("far");
    expect(visible(group).filter((mesh) => fine.includes(mesh as InstancedMesh))).toEqual([]);
    expect(visible(group)).toContain(meshOf(group, scene.forms.box.matrix));

    for (const level of ["near", "all"] as const) {
      detail(level);
      expect(visible(group)).toEqual(expect.arrayContaining(fine));
    }
  });

  it("повтор клетки заменяет её, null освобождает", () => {
    const { group, cell } = cityMeshes(scene);
    const before = visible(group).length;
    const windows = windowsAt(0);
    cell(3, windows);
    const first = meshOf(group, windows.glass);
    const freed = vi.fn();
    first.addEventListener("dispose", freed);

    cell(3, windowsAt(0));
    expect(freed).toHaveBeenCalledOnce();
    expect(visible(group)).toHaveLength(before + 3);

    cell(3, null);
    expect(visible(group)).toHaveLength(before);
  });
});

describe("краски сеток", () => {
  const { scene } = buildScene(
    cityOf([file("a.ts", 300), file("b.ts", 300), gone("old.ts")]),
    name,
  );
  const plotOf = (path: string) => scene.plan.plots.findIndex((plot) => plot.path === path);
  const [house, lawn] = [plotOf("a.ts"), plotOf("old.ts")];

  // цвета всех экземпляров по участкам
  const colors = (group: Object3D) =>
    shapes.flatMap((shape) => {
      const { matrix, plot } = scene.forms[shape];
      if (plot.length === 0) return [];
      const mesh = meshOf(group, matrix);
      return Array.from(plot, (owner, index) => ({ owner, hex: colorAt(mesh, index).getHex() }));
    });

  it("подсвечивает экземпляры только своего дома и возвращает прежний цвет", () => {
    const { group, paint, highlight } = cityMeshes(scene);
    paint(red, "light");
    const before = colors(group);

    highlight(house);
    const lit = colors(group);
    before.forEach(({ owner, hex }, index) => {
      if (owner === house) expect(lit[index]!.hex).not.toBe(hex);
      else expect(lit[index]!.hex).toBe(hex);
    });
    expect(before.some(({ owner }) => owner === house)).toBe(true);

    highlight(null);
    expect(colors(group)).toEqual(before);
  });

  it("смена красок перекрашивает газон, подсвеченный дом, землю и клетку, добавленную после", () => {
    const { group, paint, highlight, cell } = cityMeshes(scene);
    paint(red, "light");
    highlight(house);
    paint(blue, "dark");

    const { matrix, plot } = scene.forms.box;
    const box = meshOf(group, matrix);
    expect(colorAt(box, plot.indexOf(lawn)).getHex()).toBe(blue.roles.park.getHex());

    // подсветка пережила смену красок и снимается в новой теме
    const fresh = cityMeshes(scene);
    fresh.paint(blue, "dark");
    fresh.highlight(house);
    expect(colors(group)).toEqual(colors(fresh.group));
    highlight(null);
    fresh.highlight(null);
    expect(colors(group)).toEqual(colors(fresh.group));

    const ground = visible(group).find((mesh) => !(mesh instanceof InstancedMesh))!;
    const color = new Color().fromBufferAttribute(
      ground.geometry.getAttribute("color") as never,
      0,
    );
    expect(color.getHex()).toBe(blue.roles.base.getHex());

    const windows = windowsAt(0);
    cell(0, windows);
    expect(materialOf(group, windows.glass).color.getHex()).toBe(blue.roles.glass.getHex());
    expect(materialOf(group, windows.lit).color.getHex()).toBe(blue.roles.lit.getHex());
  });

  it("вечерние окна горят только в тёмной теме", () => {
    const { group, paint, cell } = cityMeshes(scene);
    const [early, late] = [windowsAt(0), windowsAt(10)];
    paint(red, "light");
    cell(0, early);

    expect(materialOf(group, early.evening)).toBe(materialOf(group, early.glass));
    expect(materialOf(group, early.glass)).toBeInstanceOf(MeshLambertMaterial);
    expect(materialOf(group, early.lit)).toBeInstanceOf(MeshBasicMaterial);

    paint(red, "dark");
    cell(1, late);
    for (const windows of [early, late])
      expect(materialOf(group, windows.evening)).toBe(materialOf(group, windows.lit));

    paint(red, "light");
    for (const windows of [early, late])
      expect(materialOf(group, windows.evening)).toBe(materialOf(group, windows.glass));
  });

  // частичная выгрузка после полной затёрла бы остальные цвета старыми
  it("подсветка сразу после смены красок не отменяет выгрузку всех цветов", () => {
    const { group, paint, highlight } = cityMeshes(scene);
    paint(red, "light");
    highlight(house);
    const { instanceColor } = meshOf(group, scene.forms.box.matrix);

    expect(instanceColor!.updateRanges).toContainEqual({
      start: 0,
      count: instanceColor!.array.length,
    });
  });

  it("освобождает все геометрии, материалы и окна", () => {
    const { group, cell, dispose } = cityMeshes(scene);
    cell(0, windowsAt(0));
    const all = visible(group);
    const freed = new Set<object>();
    for (const mesh of all)
      for (const item of [mesh.geometry, mesh.material as MeshBasicMaterial, mesh])
        (item as MeshBasicMaterial).addEventListener("dispose", () => freed.add(item));

    dispose();

    for (const mesh of all) {
      expect(freed).toContain(mesh.geometry);
      expect(freed).toContain(mesh.material);
      if (mesh instanceof InstancedMesh) expect(freed).toContain(mesh);
    }
  });
});

describe("бюджет вызовов отрисовки", () => {
  it.each<[number, Detail]>([
    [5000, "all"],
    [20_000, "near"],
  ])("%i домов, уровень %s: не больше 68, с тенями не больше 100", slow, (houses, level) => {
    const { scene, windowsOf } = buildScene(measureCity(houses), name);
    const { group, detail, cell } = cityMeshes(scene);
    // место, где в набор попадает больше всего клеток
    const wanted = scene.cells
      .map(({ x, z }) => cellsFor(level, scene.cells, x, z))
      .reduce((most, set) => (set.length > most.length ? set : most));
    detail(level);
    for (const index of wanted) cell(index, windowsOf(index));

    const meshes = visible(group);
    const labels = 24;
    const shadows = meshes.filter((mesh) => mesh.castShadow).length;
    process.stdout.write(
      `вызовы ${houses}: ${meshes.length + labels}, с тенями ${meshes.length + labels + shadows}\n`,
    );

    expect(wanted.length).toBeGreaterThan(1);
    expect(meshes.length + labels).toBeLessThanOrEqual(68);
    expect(meshes.length + labels + shadows).toBeLessThanOrEqual(100);
  });
});
