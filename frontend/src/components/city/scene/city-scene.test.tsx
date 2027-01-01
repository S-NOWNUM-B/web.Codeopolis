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
  camera: undefined as Object3D | undefined,
  canvas: undefined as HTMLCanvasElement | undefined,
  shadowMap: { enabled: false, autoUpdate: true, needsUpdate: false, type: 0 },
  canvases: 0,
  asked: undefined as object | undefined,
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
    gl.asked = (props as { gl?: object }).gl;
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
          render: (scene: Object3D, camera: Object3D) => {
            gl.frames++;
            gl.scene = scene;
            gl.camera = camera;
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
  // на загруженной машине кадры редкие, и камера едет дольше
  for (let frames = -1; frames !== gl.frames; await wait(100)) frames = gl.frames;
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
  it("не просит у браузера мощную видеокарту", () => {
    render(<CityScene {...props()} />);

    expect(gl.asked).toEqual({ powerPreference: "default" });
  });

  it("из двух подписей в одном месте видна одна", async () => {
    const [label] = scene.plan.labels;
    const twice = [label!, { ...label!, district: 1, text: "docs" }];
    render(<CityScene {...props()} scene={{ ...scene, plan: { ...scene.plan, labels: twice } }} />);
    await settle();

    let sprites = 0;
    gl.scene?.traverse((object) => {
      if (object instanceof Sprite) sprites++;
    });
    expect([sprites, labels()]).toEqual([2, 1]);
  });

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

  it("колесо мыши приближает, два пальца двигают, а ноль возвращает исходный вид", async () => {
    render(<CityScene {...props()} />);
    await settle();
    // размеров холста в jsdom нет, а сдвиг делится на них
    gl.canvas!.getBoundingClientRect = () => new DOMRect(0, 0, size.width, size.height);
    const place = () => gl.camera!.position.clone();
    const home = place();
    const scroll = (init: WheelEventInit) =>
      act(() => void gl.canvas!.dispatchEvent(new WheelEvent("wheel", init)));

    scroll({ deltaX: 30, deltaY: 20 });
    await settle();
    const panned = place();
    expect(panned.distanceTo(home)).toBeGreaterThan(0.1);
    expect(panned.y).toBeCloseTo(home.y);

    // прошлая прокрутка закончилась
    await wait(450);
    scroll({ deltaY: 3, deltaMode: 1 });
    await settle();
    expect(place().y).toBeGreaterThan(panned.y * 1.2);

    act(
      () => void window.dispatchEvent(new KeyboardEvent("keydown", { code: "Digit0", key: "0" })),
    );
    await settle();
    expect(place().distanceTo(home)).toBeLessThan(0.05);
  });

  // нажатие уходит из самого документа, как в браузере; отмена говорит, что клавишу забрал город
  const key = (type: "keydown" | "keyup", init: KeyboardEventInit) => {
    const event = new KeyboardEvent(type, { ...init, bubbles: true, cancelable: true });
    act(() => void document.body.dispatchEvent(event));
    return event.defaultPrevented;
  };
  const view = () => ({
    place: gl.camera!.position.clone(),
    turn: gl.camera!.quaternion.clone(),
  });

  it.each<[string, () => void]>([
    ["отпускание", () => void key("keyup", { code: "KeyW" })],
    ["уход из окна", () => act(() => void window.dispatchEvent(new Event("blur")))],
    ["нажатие с Cmd", () => void key("keydown", { code: "KeyC", key: "c", metaKey: true })],
  ])("клавиша ведёт камеру, пока зажата: %s останавливает", async (_, stop) => {
    render(<CityScene {...props()} />);
    await settle();
    const home = view();

    expect(key("keydown", { code: "KeyW", key: "w" })).toBe(true);
    await wait(200);
    stop();
    await settle();

    const stopped = view();
    expect(stopped.place.distanceTo(home.place)).toBeGreaterThan(0.1);
    expect(stopped.turn.angleTo(home.turn)).toBeCloseTo(0);
    await wait(200);
    expect(view().place.distanceTo(stopped.place)).toBeCloseTo(0);
  });

  it("зажатая стрелка начинает поворачивать, когда к ней добавили Shift", async () => {
    render(<CityScene {...props()} />);
    await settle();
    const home = view();

    key("keydown", { code: "ArrowLeft", key: "ArrowLeft" });
    await wait(100);
    expect(key("keydown", { code: "ShiftLeft", key: "Shift", shiftKey: true })).toBe(false);
    await wait(200);
    const turned = view();
    expect(turned.turn.angleTo(home.turn)).toBeGreaterThan(0.05);

    key("keyup", { code: "ShiftLeft", key: "Shift" });
    // поворот доплывает доли секунды, дальше город снова только едет
    await wait(700);
    const settled = view();
    await wait(200);
    key("keyup", { code: "ArrowLeft", key: "ArrowLeft" });
    expect(view().turn.angleTo(settled.turn)).toBeCloseTo(0);
    expect(view().place.distanceTo(settled.place)).toBeGreaterThan(0.1);
  });

  it("после поворота город не прыгает вбок, если Shift отпустили чуть раньше стрелки", async () => {
    render(<CityScene {...props()} />);
    await settle();
    const height = view().place.y;
    const reach = () => Math.hypot(view().place.x, view().place.z);
    const home = reach();

    key("keydown", { code: "ShiftLeft", key: "Shift", shiftKey: true });
    key("keydown", { code: "ArrowLeft", key: "ArrowLeft", shiftKey: true });
    await wait(300);
    key("keyup", { code: "ShiftLeft", key: "Shift" });
    key("keyup", { code: "ArrowLeft", key: "ArrowLeft" });
    await settle();

    // камера прошла по кругу вокруг того же места
    expect(view().place.y).toBeCloseTo(height);
    expect(Math.abs(reach() - home)).toBeLessThan(0.01);
  });

  it.each([{ metaKey: true }, { ctrlKey: true }, { altKey: true }])(
    "сочетания браузера остаются ему: %o",
    async (modifier) => {
      render(<CityScene {...props()} />);
      await settle();
      const home = view();

      for (const [code, name] of [
        ["Equal", "="],
        ["Digit0", "0"],
        ["ArrowLeft", "ArrowLeft"],
      ])
        expect(key("keydown", { code, key: name, ...modifier })).toBe(false);
      await settle();

      expect(view().place.distanceTo(home.place)).toBeCloseTo(0);
    },
  );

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
