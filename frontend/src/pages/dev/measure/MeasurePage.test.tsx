import { act, fireEvent, render, screen } from "@testing-library/react";
import { type Ref, useEffect, useImperativeHandle, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { openCity } from "@/api/cities";
import type { CityControls } from "@/components/city/scene/actions";
import { homeView } from "@/components/city/scene/camera";
import { cityOf, file } from "@/city/fixtures";
import { buildScene } from "@/city/scene/build";
import { MeasurePage } from "./MeasurePage";

const { scene } = buildScene(cityOf([file("a.ts", 300)]), "owner/name");

// холст и воркер заменены: проверяется только порядок замера и что попадает в отчёт
const fake = vi.hoisted(() => ({
  looks: [] as number[],
  // сколько окон холст недосчитается
  missing: 0,
  closed: 0,
  // render перестал рисовать, а rAF идёт
  stalled: false,
  // контекст WebGL потерян
  lost: false,
}));

// кадр и сообщение о клетках, как их отдаёт настоящий холст
function fakeCanvas(onFrame: (renderer: unknown) => void, onDetail: (state: unknown) => void) {
  const info = { render: { frame: 0, calls: 0, triangles: 0 } };
  const shadowMap = { needsUpdate: false };
  const renderer = {
    info,
    shadowMap,
    domElement: { clientWidth: 375, clientHeight: 600 },
    getPixelRatio: () => 2,
    getContext: () => ({
      RENDERER: 1,
      getExtension: () => null,
      getParameter: () => "тестовая видеокарта",
      isContextLost: () => fake.lost,
    }),
  };
  return {
    draw: () => {
      // как three: без контекста или кадра счётчики остаются от прошлой отрисовки
      if (!fake.stalled || info.render.frame === 0) {
        info.render.frame++;
        // в первом кадре ещё нет окон и подписей, а тени считаются только по просьбе
        info.render.calls = info.render.frame === 1 ? 40 : shadowMap.needsUpdate ? 85 : 68;
        info.render.triangles = 1000;
        shadowMap.needsUpdate = false;
      }
      onFrame(renderer);
    },
    shadowsAsked: () => shadowMap.needsUpdate,
    report: () => onDetail({ level: "all", cells: 1, windows: scene.windows - fake.missing }),
  };
}

vi.mock("@/api/cities", () => ({ openCity: vi.fn() }));

vi.mock("@/components/city/scene/city-scene", () => ({
  CityScene({
    controls,
    onFrame,
    onDetail,
  }: {
    controls: Ref<CityControls>;
    onFrame: (renderer: unknown) => void;
    onDetail: (state: unknown) => void;
  }) {
    const [{ draw, shadowsAsked, report }] = useState(() => fakeCanvas(onFrame, onDetail));
    useImperativeHandle(controls, () => ({
      hold() {},
      release() {},
      reset() {},
      look(distance) {
        // остановка камеры наступает не сразу, а после смены расстояния
        if (fake.looks.at(-1) !== distance) setTimeout(report, 100);
        fake.looks.push(distance);
        const twice = shadowsAsked();
        draw();
        // на 120 Гц следующий кадр, уже без теней, успевает до опроса страницы
        if (twice) draw();
      },
    }));
    useEffect(() => {
      draw();
      report();
    }, [draw, report]);
    return <canvas />;
  },
}));

let visibility: DocumentVisibilityState = "visible";

beforeEach(() => {
  Object.assign(fake, { looks: [], missing: 0, closed: 0, stalled: false, lost: false });
  visibility = "visible";
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => visibility,
  });
  vi.mocked(openCity).mockImplementation(() => ({
    id: 1,
    load: vi.fn(),
    build: vi.fn(async () => ({ scene, name: "n", branch: "", analyzedAt: "", ms: 12 })),
    windows: vi.fn(),
    close: () => {
      fake.closed++;
    },
  }));
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

const run = async (name: string, seconds: number) => {
  fireEvent.click(screen.getByRole("button", { name }));
  for (let passed = 0; passed < seconds; passed++)
    await act(() => vi.advanceTimersByTimeAsync(1000));
};

const report = () => {
  const text = screen.getByTestId("report").textContent!;
  return { text, data: JSON.parse(text.split("```json\n")[1]!.split("\n```")[0]!) };
};

describe("страница замера", () => {
  it("один набор: облёт издали и вблизи, потом покой, и всё в отчёте", async () => {
    render(<MeasurePage />);

    await run("5 000", 60);

    // вблизи камера стоит на 0,19 высоты холста
    expect(fake.looks.at(-1)).toBeCloseTo(114);
    // издали это исходный вид
    expect(fake.looks[0]).toBeCloseTo(Math.hypot(...homeView(scene.plan.radius, 375 / 600)));
    expect(fake.closed).toBe(1);
    const { text, data } = report();
    expect(text).toContain("| кадров в секунду |");
    expect(data.canvas).toEqual({ width: 375, height: 600 });
    expect(data.gpu).toBe("тестовая видеокарта");
    const [set] = data.sets;
    expect(set.buildMs).toBe(12);
    expect(set.firstFrame).toEqual({ calls: 40, triangles: 1000 });
    expect(set.invalid).toEqual([]);
    for (const pass of [set.far, set.near]) {
      expect(pass.cells).toBe(1);
      expect(pass.windows).toBe(scene.windows);
      expect(pass.complaint).toBeNull();
      // интервал поддельного rAF 16 мс
      expect(pass.stats.meanMs).toBeCloseTo(16);
      expect(pass.stats.frames).toBeGreaterThan(1200);
      // кадр с тенями в пики облёта не входит
      expect(pass.calls).toBe(68);
      expect(pass.idleFrames).toBe(0);
      expect(pass.drawnFrames).toBe(pass.stats.frames);
      expect(pass.full).toEqual({ calls: 85, triangles: 1000 });
    }
    expect(text).toContain("вблизи: кадр с тенями, всё в кадре: вызовов 85");
  });

  it("холст перестал рисовать: замер назван недействительным", async () => {
    fake.stalled = true;
    render(<MeasurePage />);

    await run("5 000", 60);

    const { text, data } = report();
    expect(data.sets[0].invalid).toHaveLength(2);
    expect(text).toContain("НЕДЕЙСТВИТЕЛЕН: издали: нарисовано 0 кадров из");
  });

  it("потеря контекста WebGL делает замер недействительным", async () => {
    render(<MeasurePage />);
    fireEvent.click(screen.getByRole("button", { name: "5 000" }));
    await act(() => vi.advanceTimersByTimeAsync(5000));

    fake.lost = true;
    for (let passed = 0; passed < 60; passed++) await act(() => vi.advanceTimersByTimeAsync(1000));

    expect(report().data.sets[0].invalid).toEqual(["был потерян контекст WebGL"]);
  });

  it("все наборы подряд: на каждый своё соединение, закрытое после него", async () => {
    render(<MeasurePage />);

    await run("Все наборы подряд", 240);

    expect(openCity).toHaveBeenCalledTimes(4);
    expect(fake.closed).toBe(4);
    expect(report().data.sets).toHaveLength(4);
  });

  it("уход вкладки в фон делает замер недействительным, а неполный набор назван", async () => {
    fake.missing = 5;
    render(<MeasurePage />);
    fireEvent.click(screen.getByRole("button", { name: "5 000" }));
    await act(() => vi.advanceTimersByTimeAsync(5000));

    visibility = "hidden";
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    visibility = "visible";
    for (let passed = 0; passed < 60; passed++) await act(() => vi.advanceTimersByTimeAsync(1000));

    const { text, data } = report();
    expect(data.sets[0].invalid).toEqual(["вкладка уходила в фон"]);
    expect(text).toContain("НЕДЕЙСТВИТЕЛЕН");
    expect(data.sets[0].near.complaint).toContain("набор неполный");
  });

  it("уход со страницы закрывает соединение", async () => {
    const view = render(<MeasurePage />);
    fireEvent.click(screen.getByRole("button", { name: "5 000" }));
    await act(() => vi.advanceTimersByTimeAsync(5000));

    view.unmount();
    await act(() => vi.advanceTimersByTimeAsync(1000));

    expect(fake.closed).toBeGreaterThan(0);
    expect(openCity).toHaveBeenCalledOnce();
  });
});
