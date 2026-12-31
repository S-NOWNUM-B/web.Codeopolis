// @vitest-environment node
import { InstancedMesh, PerspectiveCamera } from "three";
import { describe, expect, it, vi } from "vite-plus/test";
import { cityOf, file, flatTones } from "@/city/fixtures";
import { buildScene, type SceneData } from "@/city/scene/build";
import { nearLimit } from "@/city/scene/cells";
import type { Windows } from "@/city/scene/sink";
import { cityView, type Hover } from "./city-view";

const house = buildScene(cityOf([file("a.ts", 300)]), "owner/name").scene;

// двенадцать клеток в ряд вдоль x; дома в них не нужны, хватает чисел
const bigScene: SceneData = {
  ...house,
  houses: 20_000,
  cells: Array.from({ length: 12 }, (_, index) => ({
    plots: new Uint32Array(),
    x: index * 100,
    z: 0,
    houses: 1000,
    windows: 1000,
  })),
};

const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const windowsOf = (count: number): Windows => ({
  glass: Float32Array.from(Array.from({ length: count }, () => identity).flat()),
  lit: new Float32Array(),
  evening: new Float32Array(),
});

function open(scene: SceneData) {
  const camera = new PerspectiveCamera(32, 1, 1, 100_000);
  const size = { width: 900, height: 900 };
  // взгляд сверху на точку земли x с высоты y
  const look = (x: number, y: number) => {
    camera.position.set(x, y, y * 0.001);
    camera.lookAt(x, 0, 0);
    camera.updateMatrixWorld();
  };
  const answers: Array<{
    cell: number;
    resolve: (windows: Windows) => void;
    reject: (error: Error) => void;
  }> = [];
  const invalidate = vi.fn();
  const events = {
    windows: vi.fn(
      (cell: number) =>
        new Promise<Windows>((resolve, reject) => answers.push({ cell, resolve, reject })),
    ),
    onHover: vi.fn<(hover: Hover | null) => void>(),
    onDetail: vi.fn(),
  };
  const view = cityView(
    scene,
    () => ({ camera, size, invalidate }),
    () => events,
  );
  const shown = () => {
    let count = 0;
    view.group.traverseVisible((object) => {
      if (object instanceof InstancedMesh && object.instanceColor === null) count++;
    });
    return count;
  };
  const asked = () => events.windows.mock.calls.map(([cell]) => cell);
  const answer = async (count = 1) => {
    for (const { resolve } of answers.splice(0)) resolve(windowsOf(count));
    await Promise.resolve();
  };
  return { view, look, answers, answer, events, invalidate, shown, asked };
}

const [near, far] = [50, 5000];

describe("подробность большого города", () => {
  it("приблизил, отдалил, приблизил: клетка запрошена снова, пока в наборе один раз", async () => {
    const { view, look, answer, events, shown, asked } = open(bigScene);
    look(0, near);
    view.review();
    view.review();
    expect(asked()).toEqual([0, 1, 2, 3, 4]);
    await answer();
    expect(shown()).toBe(5);

    look(0, far);
    view.review();
    expect(shown()).toBe(0);
    expect(events.windows).toHaveBeenCalledTimes(5);

    look(0, near);
    view.review();
    expect(asked().slice(5)).toEqual([0, 1, 2, 3, 4]);
    await answer();
    expect(shown()).toBe(5);
  });

  it("при переезде освобождает ушедшие клетки и просит только новые", async () => {
    const { view, look, answer, shown, asked } = open(bigScene);
    look(0, near);
    view.review();
    await answer();

    look(300, near);
    view.review();

    expect(asked().slice(5)).toEqual([5]);
    expect(shown()).toBe(4);
    await answer();
    expect(shown()).toBe(5);
  });

  it("ответ на ненужную клетку выбрасывается, даже если её попросили снова", async () => {
    const { view, look, answers, answer, shown } = open(bigScene);
    look(0, near);
    view.review();
    const stale = answers.splice(0);
    look(0, far);
    view.review();
    stale[0]!.resolve(windowsOf(1));
    await Promise.resolve();
    expect(shown()).toBe(0);

    look(0, near);
    view.review();
    stale[1]!.resolve(windowsOf(1));
    await Promise.resolve();
    expect(shown()).toBe(0);
    await answer();
    expect(shown()).toBe(5);
  });

  it("отказ снимает отметку: на следующей остановке клетка просится снова", async () => {
    const { view, look, answers, asked } = open(bigScene);
    look(0, near);
    view.review();
    answers.splice(0).forEach(({ reject }) => reject(new Error("network")));
    await Promise.resolve();

    expect(asked()).toHaveLength(5);
    view.review();
    expect(asked().slice(5)).toEqual([0, 1, 2, 3, 4]);
  });

  it("сообщает уровень, когда все окна набора на месте", async () => {
    const { view, look, answers, answer, events } = open(bigScene);
    look(0, far);
    view.review();
    expect(events.onDetail).toHaveBeenLastCalledWith({ level: "far", cells: 0, windows: 0 });

    events.onDetail.mockClear();
    look(0, near);
    view.review();
    answers.shift()!.resolve(windowsOf(7));
    await Promise.resolve();
    expect(events.onDetail).not.toHaveBeenCalled();
    await answer(2);
    expect(events.onDetail).toHaveBeenLastCalledWith({ level: "near", cells: 5, windows: 15 });
  });

  it("обычный город просит все клетки с любого расстояния", () => {
    const { view, look, asked } = open({ ...bigScene, houses: 5000 });
    look(0, far);
    view.review();

    expect(asked()).toEqual([...bigScene.cells.keys()]);
    expect(nearLimit.cells).toBeLessThan(asked().length);
  });

  it("после закрытия ответы ничего не меняют", async () => {
    const { view, look, answer, events, invalidate, shown } = open(bigScene);
    look(0, near);
    view.review();
    view.close();
    invalidate.mockClear();
    events.onDetail.mockClear();
    await answer();

    expect(shown()).toBe(0);
    expect(invalidate).not.toHaveBeenCalled();
    expect(events.onDetail).not.toHaveBeenCalled();
  });

  // React вправе перезапустить эффекты холста, а город при этом остаётся тем же
  it("после закрытия открывается заново со всеми окнами", async () => {
    const { view, look, answers, answer, events, shown, asked } = open(bigScene);
    look(0, near);
    view.review();
    const stale = answers.splice(0);
    view.close();
    view.review();
    expect(asked().slice(5)).toEqual([0, 1, 2, 3, 4]);

    for (const { resolve } of stale) resolve(windowsOf(1));
    await Promise.resolve();
    expect(shown()).toBe(0);
    await answer();
    expect(shown()).toBe(5);
    expect(events.onDetail).toHaveBeenLastCalledWith({ level: "near", cells: 5, windows: 5 });
  });
});

describe("наведение", () => {
  const { x, z } = house.plan.plots[0]!;
  const center = { x: 450, y: 450 };

  function over() {
    const city = open(house);
    city.look(x, 60);
    expect(Math.abs(z)).toBeLessThan(1);
    city.view.paint({ theme: "light", tones: flatTones("#803020") });
    city.invalidate.mockClear();
    return city;
  }

  it("отдаёт номер участка и место, кадр просит только при смене дома", () => {
    const { view, events, invalidate } = over();

    view.point(center);
    expect(events.onHover).toHaveBeenLastCalledWith({ plot: 0, ...center });
    view.point({ x: 451, y: 450 });
    expect(events.onHover).toHaveBeenLastCalledWith({ plot: 0, x: 451, y: 450 });
    expect(invalidate).toHaveBeenCalledOnce();

    view.point({ x: 1, y: 1 });
    expect(events.onHover).toHaveBeenLastCalledWith(null);
    expect(invalidate).toHaveBeenCalledTimes(2);
  });

  it("начало управления камерой убирает подсказку один раз", () => {
    const { view, events } = over();
    view.point(center);
    events.onHover.mockClear();

    view.start();
    view.start();

    expect(events.onHover.mock.calls).toEqual([[null]]);
  });

  it("над пустым местом страница не тревожится", () => {
    const { view, events, invalidate } = over();

    view.point({ x: 1, y: 1 });
    view.point(null);

    expect(events.onHover).not.toHaveBeenCalled();
    expect(invalidate).not.toHaveBeenCalled();
  });
});
