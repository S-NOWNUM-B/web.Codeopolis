import { act, render } from "@testing-library/react";
import { createRef, type ReactNode, StrictMode, useEffect, useRef } from "react";
import { type DirectionalLight, InstancedMesh, type Object3D, Sprite } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { cityOf, file } from "@/city/fixtures";
import { buildScene } from "@/city/scene/build";
import type { CityControls } from "./actions";
import { CityScene, type Hover } from "./city-scene";
import * as meshes from "./meshes";

const size = { width: 1200, height: 800, top: 0, left: 0 };

// видеокарта заменена: fiber, камера и цикл кадров настоящие, а кадр только считается
const gl = vi.hoisted(() => ({
  frames: 0,
  // что было видно в последнем кадре
  scene: undefined as Object3D | undefined,
  canvas: undefined as HTMLCanvasElement | undefined,
  shadowMap: { enabled: false, autoUpdate: true, needsUpdate: false, type: 0 },
  canvases: 0,
  // настоящий Canvas сам переносит StrictMode страницы внутрь холста
  strict: false,
}));
vi.mock("@react-three/fiber", async (original) => {
  const real = await original<typeof import("@react-three/fiber")>();
  const three = await import("three");
  real.extend(three as never);
  // настоящий Canvas ждёт размеров от ResizeObserver и WebGL, которых в jsdom нет
  function Canvas({ children, ...props }: { children: ReactNode }) {
    const canvas = useRef<HTMLCanvasElement>(null);
    gl.canvases++;
    useEffect(() => {
      const element = canvas.current!;
      gl.canvas = element;
      const root = real.createRoot(element);
      void root.configure({
        ...props,
        size,
        gl: () => ({
          domElement: element,
          shadowMap: gl.shadowMap,
          setPixelRatio: () => {},
          setSize: () => {},
          render: (scene: Object3D) => {
            gl.frames++;
            gl.scene = scene;
          },
        }),
      } as never);
      root.render(gl.strict ? <StrictMode>{children}</StrictMode> : children);
      return () => root.unmount();
    });
    return <canvas ref={canvas} />;
  }
  return { ...real, Canvas };
});

const { scene, windowsOf } = buildScene(cityOf([file("a.ts", 300)]), "owner/name");

const wait = (ms: number) => act(() => new Promise((resolve) => setTimeout(resolve, ms)));
// камера останавливается за доли секунды; act отдаёт её обновления React только на выходе,
// поэтому их кадрам нужно второе ожидание
const settle = async () => {
  await wait(300);
  await wait(100);
};

beforeEach(() => {
  Object.defineProperty(document, "fonts", {
    configurable: true,
    value: { load: vi.fn(() => Promise.resolve([])) },
  });
  // холста с рисованием в jsdom нет, и он пишет об этом в консоль
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  Object.assign(gl, { frames: 0, canvases: 0, strict: false });
  Object.assign(gl.shadowMap, { enabled: false, autoUpdate: true, needsUpdate: false });
});
afterEach(() => vi.restoreAllMocks());

const props = () => ({
  scene,
  windows: vi.fn(async (cell: number) => windowsOf(cell)),
  wheel: "pan" as const,
  controls: createRef<CityControls>(),
  onHover: vi.fn<(hover: Hover | null) => void>(),
  onFrame: vi.fn(),
  onDetail: vi.fn(),
});

const move = (x: number, y: number) =>
  act(() => {
    gl.canvas!.dispatchEvent(
      new PointerEvent("pointermove", { clientX: x, clientY: y, isPrimary: true }),
    );
  });

const labels = () => {
  let count = 0;
  gl.scene?.traverseVisible((object) => {
    if (object instanceof Sprite) count++;
  });
  return count;
};

// сетки окон: только у них нет цвета экземпляра
const panes = () => {
  let count = 0;
  gl.scene?.traverseVisible((object) => {
    if (object instanceof InstancedMesh && object.instanceColor === null) count++;
  });
  return count;
};

describe("холст города", () => {
  it("показывает город с окнами и подписями и замирает", async () => {
    const given = props();
    render(<CityScene {...given} />);
    await settle();

    expect(gl.frames).toBeGreaterThan(0);
    expect(given.onFrame).toHaveBeenCalledTimes(gl.frames);
    expect(given.windows.mock.calls).toEqual(scene.cells.map((_, cell) => [cell]));
    expect(given.onDetail).toHaveBeenLastCalledWith({
      level: "all",
      cells: 1,
      windows: scene.windows,
    });
    expect(labels()).toBe(1);

    const drawn = gl.frames;
    await settle();
    expect(gl.frames).toBe(drawn);
  });

  it("наведение рисует один кадр на смену дома, а холст страницы не перерисовывается", async () => {
    const given = props();
    const view = render(<CityScene {...given} />);
    await settle();
    const [drawn, canvases] = [gl.frames, gl.canvases];

    move(600, 400);
    expect(given.onHover).toHaveBeenLastCalledWith({ plot: 0, x: 600, y: 400 });
    // страница показала подсказку и передала новые обработчики
    const next = { ...given, onHover: vi.fn(), onDetail: vi.fn() };
    view.rerender(<CityScene {...next} />);
    move(601, 400);
    await settle();

    expect(gl.canvases).toBe(canvases);
    expect(gl.frames).toBe(drawn + 1);
    expect(next.onHover).toHaveBeenLastCalledWith({ plot: 0, x: 601, y: 400 });
  });

  it("управление убирает подсказку и доводит нажатие кнопки до остановки", async () => {
    const given = props();
    const view = render(<CityScene {...given} />);
    await settle();
    move(600, 400);
    const drawn = gl.frames;

    act(() => given.controls.current!.hold("turnLeft"));
    expect(given.onHover).toHaveBeenLastCalledWith(null);
    await wait(100);
    const held = gl.frames;
    expect(held).toBeGreaterThan(drawn);
    // перерисовка страницы не обрывает удержание
    view.rerender(<CityScene {...given} onHover={vi.fn()} />);
    await wait(200);
    expect(gl.frames).toBeGreaterThan(held + 3);

    act(() => given.controls.current!.release("turnLeft"));
    await wait(1500);
    const stopped = gl.frames;
    await settle();
    expect(gl.frames).toBe(stopped);
  });

  it("возврат исходного вида убирает подсказку", async () => {
    const given = props();
    render(<CityScene {...given} />);
    await settle();
    move(600, 400);
    expect(given.onHover).toHaveBeenLastCalledWith({ plot: 0, x: 600, y: 400 });

    act(() => given.controls.current!.reset());

    expect(given.onHover).toHaveBeenLastCalledWith(null);
  });

  it("смена темы красит те же сетки и снова замирает", async () => {
    const build = vi.spyOn(meshes, "cityMeshes");
    render(<CityScene {...props()} />);
    await settle();
    const city = build.mock.results[0]!.value as ReturnType<typeof meshes.cityMeshes>;
    const paint = vi.spyOn(city, "paint");
    const drawn = gl.frames;

    await act(async () => document.documentElement.classList.add("dark-mode"));
    await settle();

    expect(build).toHaveBeenCalledOnce();
    expect(paint.mock.calls.map(([, theme]) => theme)).toEqual(["dark"]);
    expect(gl.frames).toBeGreaterThan(drawn);
    expect(gl.frames).toBeLessThan(drawn + 5);
  });

  it("тени считаются один раз и заново после потери контекста", async () => {
    render(<CityScene {...props()} />);
    await settle();
    expect(gl.shadowMap).toMatchObject({ enabled: true, autoUpdate: false, needsUpdate: true });
    const drawn = gl.frames;

    gl.shadowMap.needsUpdate = false;
    act(() => {
      gl.canvas!.dispatchEvent(new Event("webglcontextrestored"));
    });
    await settle();

    expect(gl.shadowMap.needsUpdate).toBe(true);
    expect(gl.frames).toBeGreaterThan(drawn);
  });

  // точка карты теней накрывает кусок земли под наклоном к солнцу: без запаса земля в полосах
  it.each([28, 330, 1000])("при радиусе %d земля не затеняет сама себя", async (radius) => {
    render(<CityScene {...props()} scene={{ ...scene, plan: { ...scene.plan, radius } }} />);
    await settle();
    const { position, shadow } = gl.scene!.getObjectByProperty(
      "isDirectionalLight",
      true,
    ) as DirectionalLight;
    const { left, right, near, far } = shadow.camera;
    const texel = (right - left) / shadow.mapSize.width;
    const slope = Math.hypot(position.x, position.z) / position.y;

    // точка размытия и половина соседней от сглаживания
    expect(-shadow.bias * (far - near)).toBeGreaterThanOrEqual(texel * 1.5 * slope);
  });

  it("на большом городе теней нет", async () => {
    render(<CityScene {...props()} scene={{ ...scene, houses: 20_000 }} />);
    await settle();

    expect(gl.shadowMap.enabled).toBe(false);
  });

  it("в StrictMode город цел, а при уходе всё освобождается", async () => {
    gl.strict = true;
    const given = props();
    const build = vi.spyOn(meshes, "cityMeshes");
    const view = render(
      <StrictMode>
        <CityScene {...given} />
      </StrictMode>,
    );
    await settle();
    expect(given.onDetail).toHaveBeenLastCalledWith({
      level: "all",
      cells: 1,
      windows: scene.windows,
    });
    expect(panes()).toBeGreaterThan(0);
    expect(labels()).toBe(1);
    const freed = vi.fn();
    for (const { value } of build.mock.results)
      (value as ReturnType<typeof meshes.cityMeshes>).group.traverse((object) =>
        object.addEventListener("dispose" as never, freed as never),
      );
    freed.mockClear();

    view.unmount();
    await settle();

    expect(freed).toHaveBeenCalled();
    const drawn = gl.frames;
    await settle();
    expect(gl.frames).toBe(drawn);
  });
});
