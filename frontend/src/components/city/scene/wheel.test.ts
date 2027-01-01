import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { createScrolls } from "./wheel";

interface Sample {
  deltaX?: number;
  deltaY?: number;
  deltaMode?: number;
  wheelDeltaY?: number;
  ctrlKey?: boolean;
  at?: number;
}

const event = ({ at = 0, wheelDeltaY, ...init }: Sample) =>
  Object.defineProperties(new WheelEvent("wheel", init), {
    timeStamp: { value: at },
    wheelDeltaY: { value: wheelDeltaY },
  });
const read = (sample: Sample) => createScrolls()(event(sample));
// что сделает прокрутка: на щелчок и щипок масштаб меняется, на сдвиг остаётся прежним
const zooms = (sample: Sample) => read(sample).zooms;

afterEach(() => vi.unstubAllGlobals());

describe("чем прокрутили", () => {
  it.each<[string, Sample]>([
    ["Firefox, строки", { deltaY: 3, deltaMode: 1, wheelDeltaY: -144 }],
    ["Windows, страницы", { deltaY: 1, deltaMode: 2, wheelDeltaY: -120 }],
    ["Chrome на Windows", { deltaY: 100, wheelDeltaY: -120 }],
    ["Chrome на Linux", { deltaY: -120, wheelDeltaY: 120 }],
    ["Chrome на Mac", { deltaY: 4, wheelDeltaY: -120 }],
    ["Safari на Mac", { deltaY: 4.000244140625, wheelDeltaY: -12 }],
  ])("%s: это мышь", (_, sample) => {
    expect(zooms(sample)).toBe(true);
  });

  it.each([0.5, 1.1, 1.75, 2.5, 5])("при масштабе страницы %f щелчок узнаётся", (ratio) => {
    vi.stubGlobal("innerWidth", window.outerWidth / ratio);
    vi.stubGlobal("innerHeight", window.outerHeight / ratio);
    const wheelDeltaY = Math.trunc(-120 / ratio);

    expect(zooms({ deltaY: 100 / ratio, wheelDeltaY })).toBe(true);
    expect(zooms({ deltaY: 10 / ratio, wheelDeltaY: Math.trunc(-12 / ratio) })).toBe(false);
  });

  it.each<[string, Sample]>([
    ["Mac, начало", { deltaY: 1, wheelDeltaY: -3 }],
    ["Mac, рывок", { deltaY: 40, wheelDeltaY: -120 }],
    ["Firefox на Mac, дробный", { deltaY: 10.5, wheelDeltaY: -32 }],
    ["Windows, начало", { deltaY: 7, wheelDeltaY: -8 }],
    ["наискосок", { deltaX: 2, deltaY: 100, wheelDeltaY: -120 }],
    ["вбок", { deltaX: 12 }],
    ["без wheelDelta", { deltaY: 30 }],
    ["колесо вбок, строки", { deltaX: 3, deltaMode: 1 }],
  ])("%s: это тачпад", (_, sample) => {
    expect(zooms(sample)).toBe(false);
  });

  it("панель сбоку от страницы не выдаёт быстрый тачпад за колесо", () => {
    vi.stubGlobal("innerWidth", window.outerWidth / 2);

    expect(zooms({ deltaY: 30, wheelDeltaY: -36 })).toBe(false);
  });

  it("посреди жеста решение не меняется, а после паузы принимается заново", () => {
    const scrolls = createScrolls();
    const notch = { deltaY: 100, wheelDeltaY: -120 };

    expect(scrolls(event({ deltaY: 5, wheelDeltaY: -6, at: 1000 })).zooms).toBe(false);
    expect(scrolls(event({ ...notch, at: 1300 })).zooms).toBe(false);
    expect(scrolls(event({ ...notch, at: 1701 })).zooms).toBe(true);
    expect(scrolls(event({ deltaY: 5, wheelDeltaY: -6, at: 1800 })).zooms).toBe(true);
  });

  it("щипок не выдаёт следующий жест за колесо", () => {
    const scrolls = createScrolls();

    scrolls(event({ deltaY: -2, wheelDeltaY: 120, ctrlKey: true, at: 1000 }));

    expect(scrolls(event({ deltaY: 5, wheelDeltaY: -15, at: 1100 })).zooms).toBe(false);
  });

  // доля расстояния, которая остаётся после прокрутки
  it.each<[string, Sample, number]>([
    ["щелчок", { deltaY: -100, wheelDeltaY: 120 }, 0.95 ** 4.9],
    ["щелчок назад", { deltaY: 100, wheelDeltaY: -120 }, 0.95 ** -4.9],
    ["медленный щелчок на Mac", { deltaY: -4, wheelDeltaY: 120 }, 0.95 ** 1.96],
    ["быстрая прокрутка", { deltaY: -900, wheelDeltaY: 1080 }, 0.95 ** 5.88],
    ["три строки", { deltaY: -3, deltaMode: 1 }, 0.95 ** 5.88],
    ["доля строки у точного колеса", { deltaY: -0.375, deltaMode: 1 }, 0.95 ** 0.735],
    ["страница", { deltaY: -1, deltaMode: 2 }, 0.95 ** 5.88],
    ["много строк с Ctrl", { deltaY: -20, deltaMode: 1, ctrlKey: true }, 0.95 ** 5.88],
    ["щипок", { deltaY: -20, ctrlKey: true }, 0.95 ** 2],
    ["колесо Chrome с Ctrl", { deltaY: -300, ctrlKey: true }, 0.95 ** 5.88],
  ])("%s", (_, sample, share) => {
    expect(read(sample).share).toBeCloseTo(share);
  });
});
