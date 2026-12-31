import { focusManager, onlineManager } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { type Ref, useEffect, useImperativeHandle } from "react";
import { createMemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { App } from "@/app/App";
import { routes } from "@/app/routes";
import type { CityControls } from "@/components/city/scene/actions";
import type { Hover } from "@/components/city/scene/city-scene";
import { cityOf, file, folder, gone } from "@/city/fixtures";
import { BINARY, UNCOUNTED, type City } from "@/city/history";
import { buildScene } from "@/city/scene/build";
import type { Failure, Reply, Request } from "@/city/scene/protocol";
// заранее, чтобы ленивый маршрут не ждал разбора three дольше, чем ждут проверки
import "./CityPage";

const camera = vi.hoisted(() => ({
  hold: vi.fn(),
  release: vi.fn(),
  reset: vi.fn(),
  look: vi.fn(),
}));
const scene = vi.hoisted(() => ({
  mounted: vi.fn(),
  wheel: "",
  hover: undefined as ((hover: Hover | null) => void) | undefined,
}));

// WebGL в jsdom нет: сцена заменена, проверяется связь страницы с ней
vi.mock("@/components/city/scene/city-scene", () => ({
  CityScene: (props: {
    controls: Ref<CityControls>;
    wheel: string;
    onHover: (hover: Hover | null) => void;
  }) => {
    scene.wheel = props.wheel;
    scene.hover = props.onHover;
    useImperativeHandle(props.controls, () => camera, []);
    useEffect(() => void scene.mounted(), []);
    return <canvas />;
  },
}));

// соединение настоящее, подменён только сам воркер
class FakeWorker extends EventTarget {
  static all: FakeWorker[] = [];
  posted: Request[] = [];
  terminate = vi.fn();

  constructor() {
    super();
    FakeWorker.all.push(this);
  }

  postMessage(request: Request) {
    this.posted.push(request);
  }

  send(reply: Reply) {
    act(() => {
      this.dispatchEvent(new MessageEvent("message", { data: reply }));
    });
  }
}

const worker = () =>
  waitFor(() => {
    const last = FakeWorker.all.at(-1);
    expect(last?.posted.length).toBeGreaterThan(0);
    return last!;
  });

const town = cityOf([
  file("src/deep/folder/app.ts", 300),
  file("logo.png", BINARY),
  file("data.bin", UNCOUNTED),
]);

function loaded(city: City = town, branch = "main"): Reply {
  return {
    type: "scene",
    scene: buildScene(city, "Owner/Name").scene,
    name: "Owner/Name",
    branch,
    analyzedAt: "2026-12-30T10:00:00Z",
    ms: 1,
  };
}

function open(entry: string | { pathname: string; state: unknown } = "/app/Owner/Name") {
  const router = createMemoryRouter(routes, { initialEntries: [entry] });
  const view = render(<App router={router} />);
  return { router, view };
}

async function ready(city?: City, entry?: Parameters<typeof open>[0]) {
  const opened = open(entry);
  (await worker()).send(loaded(city));
  await screen.findByRole("button", { name: "Ближе" });
  return opened;
}

const heading = (name: string) => screen.findByRole("heading", { level: 1, name });
const link = (name: string) => screen.getByRole("link", { name }).getAttribute("href");

const legendBox = () => screen.getByText("Легенда").closest("details")!;

const hover = (plot: number, x = 100, y = 100) => act(() => scene.hover!({ plot, x, y }));

const plotOf = (city: City, path: string) =>
  buildScene(city, "Owner/Name").scene.plan.plots.findIndex((plot) => plot.path === path);

// щипок по тачпаду приходит событием wheel с ctrlKey: если его не отменить, увеличится вся страница
function cancelled(on: Element, init: WheelEventInit) {
  const event = new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY: -10, ...init });
  on.dispatchEvent(event);
  return event.defaultPrevented;
}

describe("страница города", () => {
  let webgl: () => object | null;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    FakeWorker.all = [];
    webgl = () => ({ getExtension: () => null });
    vi.stubGlobal("Worker", FakeWorker);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
      () => webgl() as RenderingContext | null,
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Reflect.deleteProperty(HTMLElement.prototype, "offsetWidth");
    Reflect.deleteProperty(HTMLElement.prototype, "offsetHeight");
    focusManager.setFocused(undefined);
    onlineManager.setOnline(true);
  });

  it("пока город считается, показывает индикатор и просит город по адресу", async () => {
    open("/app/Owner/Name");

    const first = await worker();

    expect(first.posted).toEqual([{ type: "load", url: "/api/cities/Owner/Name" }]);
    expect(screen.getByRole("status").textContent).toBe("Строим город");
  });

  it.each<[Failure, string, string]>([
    ["not-found", "Этого города ещё нет", "Репозиторий не разбирался или город уже вытеснен"],
    ["busy", "Сервер занят", "Слишком много запросов, попробуйте через минуту"],
    ["network", "Город не загрузился", "Проверьте сеть: сервер не отвечает"],
    ["layout", "Город не разложился", "Это ошибка на нашей стороне"],
  ])("на отказ %s объясняет, что случилось", async (kind, title, text) => {
    open();

    (await worker()).send({ type: "failed", kind });

    expect(await heading(title)).toBeDefined();
    expect(screen.getByText(text)).toBeDefined();
    expect(scene.mounted).not.toHaveBeenCalled();
  });

  it("«Построить» ведёт на главную с этим репозиторием", async () => {
    open();
    (await worker()).send({ type: "failed", kind: "not-found" });
    await heading("Этого города ещё нет");

    expect(link("Построить")).toBe("/?repo=Owner/Name");
  });

  it.each<Failure>(["busy", "network"])(
    "после %s «Повторить» просит город заново",
    async (kind) => {
      onlineManager.setOnline(false);
      open();
      const first = await worker();
      first.send({ type: "failed", kind });

      fireEvent.click(await screen.findByRole("button", { name: "Повторить" }));

      await waitFor(() => expect(first.posted).toHaveLength(2));
      expect(screen.getByRole("status").textContent).toBe("Строим город");
      first.send(loaded());
      expect(await screen.findByRole("button", { name: "Ближе" })).toBeDefined();
    },
  );

  it("в пустом городе объясняет, что строить нечего", async () => {
    open();

    (await worker()).send(loaded(cityOf([gone("a.ts"), gone("b.ts")])));

    expect(await heading("В городе пусто")).toBeDefined();
    expect(screen.getByText("Все файлы репозитория удалены, строить нечего")).toBeDefined();
    expect(link("На главную")).toBe("/");
    expect(scene.mounted).not.toHaveBeenCalled();
  });

  it.each([
    ["нет", () => null],
    [
      "запрещён расширением браузера",
      () => {
        throw new Error("blocked");
      },
    ],
  ])("когда WebGL 2 %s, воркер не запускает", async (_, answer) => {
    webgl = answer;
    open();

    expect(await heading("Браузер без 3D")).toBeDefined();
    expect(link("На главную")).toBe("/");
    expect(FakeWorker.all).toHaveLength(0);
  });

  it("в шапке имя, ветка, дата разбора и ссылки", async () => {
    await ready();

    expect(screen.getByRole("heading", { level: 1, name: "Owner/Name" })).toBeDefined();
    expect(screen.getByText("main")).toBeDefined();
    expect(screen.getByText("30 декабря 2026 г.")).toBeDefined();
    expect(link("Codeopolis")).toBe("/");
    expect(link("Обновить")).toBe("/?repo=Owner/Name");
    expect(screen.queryByText("по сохранённой копии: GitHub не отвечал")).toBeNull();
  });

  it("помечает город из сохранённой копии", async () => {
    await ready(town, {
      pathname: "/app/Owner/Name",
      state: { stale: true, analyzedAt: "2026-12-30T10:00:00.000Z" },
    });

    expect(screen.getByText("по сохранённой копии: GitHub не отвечал")).toBeDefined();
  });

  it("после нового разбора старая запись истории копией его не называет", async () => {
    await ready(town, {
      pathname: "/app/Owner/Name",
      state: { stale: true, analyzedAt: "2026-12-29T10:00:00Z" },
    });

    expect(screen.queryByText("по сохранённой копии: GitHub не отвечал")).toBeNull();
  });

  it("возврат на вкладку и появление сети не считают город заново", async () => {
    await ready();

    await act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
    });

    expect(FakeWorker.all).toHaveLength(1);
    expect(FakeWorker.all[0]!.posted).toHaveLength(1);
    expect(scene.mounted).toHaveBeenCalledOnce();
  });

  it("уход со страницы во время расчёта останавливает воркер", async () => {
    const { view } = open();
    const first = await worker();

    view.unmount();

    expect(first.terminate).toHaveBeenCalledOnce();
  });

  it("другой город это новый воркер и новая сцена", async () => {
    const { router } = await ready();

    await act(() => router.navigate("/app/other/repo"));
    const next = await waitFor(() => {
      expect(FakeWorker.all).toHaveLength(2);
      return worker();
    });
    next.send(loaded());
    await screen.findByRole("button", { name: "Ближе" });

    expect(FakeWorker.all[0]!.terminate).toHaveBeenCalledOnce();
    expect(next.posted).toEqual([{ type: "load", url: "/api/cities/other/repo" }]);
    expect(scene.mounted).toHaveBeenCalledTimes(2);
  });

  it("легенда называет виды зданий и районы", async () => {
    await ready(cityOf([...folder("src", 6), ...folder("docs", 5)]));
    const legend = legendBox();

    for (const text of [
      "Капитолий",
      "Стадион",
      "Библиотека",
      "Торговый центр",
      "Дома и башни",
      "Этажи растут вместе с числом строк",
      "Светятся окна: файл менялся в последних коммитах",
    ])
      expect(within(legend).getByText(text)).toBeDefined();
    const districts = within(legend).getByRole("list", { name: "Районы" });
    expect(
      within(districts)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["src6", "docs5"]);
    expect(within(legend).queryByText(/и ещё/)).toBeNull();
  });

  it("районы сверх двадцати четырёх в легенде идут числом", async () => {
    await ready(cityOf(Array.from({ length: 30 }, (_, index) => folder(`d${index}`, 5)).flat()));
    const districts = screen.getByRole("list", { name: "Районы" });

    expect(within(districts).getAllByRole("listitem")).toHaveLength(24);
    expect(screen.getByText("и ещё 6")).toBeDefined();
  });

  it.each([
    [1200, 800, true],
    [375, 667, false],
    [1200, 600, false],
  ])("на экране %ix%i легенда открыта: %s", async (width, height, opened) => {
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(width);
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(height);
    await ready();

    expect(legendBox().open).toBe(opened);
  });

  it.each([
    ["src/deep/folder/app.ts", "строк: 300, Дома и башни"],
    ["logo.png", "двоичный файл, Торговый центр"],
    ["data.bin", "строки не подсчитаны, Дома и башни"],
  ])("подсказка над %s называет путь, строки и вид", async (path, text) => {
    await ready();

    hover(plotOf(town, path));

    const tip = screen.getByRole("tooltip");
    expect(tip.textContent).toBe(path + text);
    act(() => scene.hover!(null));
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("у правого нижнего края подсказка не выходит за холст", async () => {
    Object.defineProperties(HTMLElement.prototype, {
      offsetWidth: { configurable: true, get: () => 200 },
      offsetHeight: { configurable: true, get: () => 60 },
    });
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(375);
    vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(400);
    await ready();

    hover(0, 360, 390);
    const tip = screen.getByRole("tooltip");
    expect([tip.style.left, tip.style.top]).toEqual(["167px", "316px"]);
    hover(0, 20, 30);
    expect([tip.style.left, tip.style.top]).toEqual(["34px", "44px"]);
  });

  it.each([
    ["Вперёд", "forward"],
    ["Назад", "back"],
    ["Влево", "left"],
    ["Вправо", "right"],
    ["Повернуть влево", "turnLeft"],
    ["Повернуть вправо", "turnRight"],
    ["Наклонить вверх", "tiltUp"],
    ["Наклонить вниз", "tiltDown"],
    ["Ближе", "zoomIn"],
    ["Дальше", "zoomOut"],
  ])("«%s» действует, пока кнопка нажата", async (name, action) => {
    await ready();
    const button = screen.getByRole("button", { name });

    fireEvent.keyDown(button, { key: "Enter" });
    expect(camera.hold).toHaveBeenCalledWith(action);
    expect(camera.release).not.toHaveBeenCalled();

    fireEvent.keyUp(button, { key: "Enter" });
    expect(camera.release).toHaveBeenCalledWith(action);
  });

  it("возвращает исходный вид", async () => {
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "Вернуть исходный вид" }));
    expect(camera.reset).toHaveBeenCalledOnce();
  });

  it("на пульте есть все кнопки камеры", async () => {
    await ready();
    for (const name of [
      "Вперёд",
      "Назад",
      "Влево",
      "Вправо",
      "Повернуть влево",
      "Повернуть вправо",
      "Наклонить вверх",
      "Наклонить вниз",
      "Ближе",
      "Дальше",
      "Вернуть исходный вид",
      "Колесо приближает",
    ])
      expect(screen.getByRole("button", { name })).toBeDefined();
  });

  it("кнопка колеса меняет wheel у сцены", async () => {
    await ready();
    expect(scene.wheel).toBe("pan");

    fireEvent.click(screen.getByRole("button", { name: "Колесо приближает" }));

    expect(scene.wheel).toBe("zoom");
  });

  it("щипок над пультом и легендой не увеличивает страницу, а прокрутка остаётся", async () => {
    await ready();
    for (const on of [screen.getByRole("button", { name: "Ближе" }), screen.getByText("Легенда")]) {
      expect(cancelled(on, { ctrlKey: true })).toBe(true);
      expect(cancelled(on, {})).toBe(false);
    }
  });
});
