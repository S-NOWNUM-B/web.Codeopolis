// замер нагрузки города на устройстве: только для разработки
import { createRef, useEffect, useRef, useState } from "react";
import type { WebGLRenderer } from "three";
import { openCity, type CityConnection } from "@/api/cities";
import { Button } from "@/components/base/buttons/button";
import type { CityControls } from "@/components/city/scene/actions";
import { homeView } from "@/components/city/scene/camera";
import { CityScene } from "@/components/city/scene/city-scene";
import { measureCity } from "@/city/fixtures";
import { isBig } from "@/city/scene/cells";
import type { Loaded } from "@/city/scene/protocol";
import { devMarker } from "../marker";
import {
  detailComplaint,
  type DetailState,
  drawComplaints,
  type Draws,
  expectedDetail,
  frameStats,
  levelFor,
  measureSets,
  type MeasureSet,
  type Pass,
  type PassResult,
  type Report,
  reportText,
  sceneLoad,
  type SetResult,
} from "./measure";

const passMs = 20_000;
// первые кадры после смены вида считаются отдельно: они платят за загрузку буферов
const warmupMs = 1000;
const settleMs = 3000;
const idleMs = 3000;
const detailTimeout = 60_000;
const fullFrameMs = 500;
// расстояние вблизи в долях высоты холста: окно занимает на экране чуть больше 2 пикселей
const nearShare = 0.19;

// то, что холст сообщает о себе за один набор
function createProbe() {
  const probe = {
    renderer: null as WebGLRenderer | null,
    detail: null as DetailState | null,
    first: null as Draws | null,
    full: null as Draws | null,
    lost: false,
    peak: { calls: 0, triangles: 0 },
    controls: createRef<CityControls>(),
    onDetail: (state: DetailState) => {
      probe.detail = state;
    },
    onFrame: (renderer: WebGLRenderer) => {
      probe.renderer = renderer;
      // счётчики обнуляются на каждом кадре, поэтому читаются сразу
      const { calls, triangles } = renderer.info.render;
      probe.first ??= { calls, triangles };
      probe.full ??= { calls, triangles };
      // без контекста render выходит сразу, а rAF идёт: числа выглядели бы правдоподобно
      probe.lost ||= renderer.getContext().isContextLost();
      probe.peak.calls = Math.max(probe.peak.calls, calls);
      probe.peak.triangles = Math.max(probe.peak.triangles, triangles);
    },
  };
  return probe;
}

type Probe = ReturnType<typeof createProbe>;

interface Live {
  set: MeasureSet;
  connection: CityConnection;
  loaded: Loaded;
  probe: Probe;
}

function pause(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const stop = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", stop);
      resolve();
    }, ms);
    signal.addEventListener("abort", stop, { once: true });
  });
}

async function until(ready: () => boolean, signal: AbortSignal) {
  for (let passed = 0; !ready() && passed < detailTimeout; passed += 100) await pause(100, signal);
}

// облёт по кругу: по кадру на каждый вызов requestAnimationFrame
function orbit(probe: Probe, distance: number, from: number, signal: AbortSignal) {
  const warmup: number[] = [];
  const frames: number[] = [];
  return new Promise<{ warmup: number[]; frames: number[]; drawn: number }>((resolve, reject) => {
    // счётчик кадров three на начало замеряемой части
    let before = 0;
    let started: number | undefined;
    let previous = 0;
    const tick = (now: number) => {
      if (signal.aborted) return reject(signal.reason);
      if (started === undefined) started = now;
      else (now - started <= warmupMs ? warmup : frames).push(now - previous);
      previous = now;
      const passed = now - started;
      const drawn = probe.renderer?.info.render.frame ?? 0;
      if (passed <= warmupMs) before = drawn;
      if (passed >= warmupMs + passMs) return resolve({ warmup, frames, drawn: drawn - before });
      const turn = (Math.max(0, passed - warmupMs) / passMs) * Math.PI * 2;
      probe.controls.current?.look(distance, from + turn);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

// пики облёта набраны без прохода теней, поэтому он заказывается отдельно на неподвижной камере
async function fullFrame(probe: Probe, distance: number, azimuth: number, signal: AbortSignal) {
  probe.full = null;
  if (probe.renderer) probe.renderer.shadowMap.needsUpdate = true;
  probe.controls.current?.look(distance, azimuth);
  // остаётся первый же кадр: следующие рисуются уже без теней
  for (let passed = 0; !probe.full && passed < fullFrameMs; passed += 10) await pause(10, signal);
  return probe.full;
}

async function measurePass(live: Live, pass: Pass, signal: AbortSignal): Promise<PassResult> {
  const { probe, loaded } = live;
  const { scene } = loaded;
  const level = levelFor(scene, pass);
  await until(() => probe.renderer !== null, signal);
  const canvas = probe.renderer?.domElement;
  const width = canvas?.clientWidth || 1;
  const height = canvas?.clientHeight || 1;
  const home = homeView(scene.plan.radius, width / height);
  const [east, , south] = home;
  const from = Math.atan2(east, south);
  const distance = pass === "near" ? nearShare * height : Math.hypot(...home);
  if (pass === "near") {
    probe.detail = null;
    probe.controls.current?.look(distance, from);
  }
  await until(() => probe.detail?.level === level, signal);
  probe.peak = { calls: 0, triangles: 0 };
  const { warmup, frames, drawn: drawnFrames } = await orbit(probe, distance, from, signal);
  const { calls, triangles } = probe.peak;
  const detail = probe.detail;
  // за паузу камера встаёт и появляются подписи
  await pause(settleMs, signal);
  const full = await fullFrame(probe, distance, from, signal);
  await pause(fullFrameMs, signal);
  const drawn = probe.renderer?.info.render.frame ?? 0;
  await pause(idleMs, signal);
  return {
    stats: frameStats(frames),
    warmupWorstMs: Math.round(Math.max(0, ...warmup)),
    level: detail?.level ?? null,
    cells: detail?.cells ?? 0,
    windows: detail?.windows ?? 0,
    complaint: detailComplaint(expectedDetail(scene, pass), detail),
    calls,
    triangles,
    drawnFrames,
    full,
    instanceBytes: 76 * sceneLoad(scene).instances + 64 * (detail?.windows ?? 0),
    idleFrames: (probe.renderer?.info.render.frame ?? 0) - drawn,
  };
}

// сведения об устройстве берутся у того же контекста, которым рисовался город
function deviceOf(renderer: WebGLRenderer | null) {
  const context = renderer?.getContext();
  const info = context?.getExtension("WEBGL_debug_renderer_info");
  const gpu: unknown = context?.getParameter(
    info ? info.UNMASKED_RENDERER_WEBGL : context.RENDERER,
  );
  return {
    gpu: typeof gpu === "string" ? gpu : "неизвестна",
    pixelRatio: renderer?.getPixelRatio() ?? 0,
    canvas: {
      width: renderer?.domElement.clientWidth ?? 0,
      height: renderer?.domElement.clientHeight ?? 0,
    },
  };
}

const noop = () => {};

export function MeasurePage() {
  const [live, setLive] = useState<Live | null>(null);
  const [status, setStatus] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [running, setRunning] = useState(false);
  const abort = useRef<AbortController | null>(null);

  // уход со страницы обрывает замер и останавливает воркер
  useEffect(() => () => abort.current?.abort(), []);

  async function measureSet(set: MeasureSet, signal: AbortSignal) {
    const result: SetResult = {
      id: set.id,
      title: set.title,
      invalid: [],
      buildMs: 0,
      houses: 0,
      windows: 0,
      cells: 0,
      groundBytes: 0,
      shadows: false,
      firstFrame: null,
      far: null,
      near: null,
    };
    let device = deviceOf(null);
    let probe: Probe | null = null;
    let hidden = false;
    const watch = () => {
      hidden ||= document.visibilityState !== "visible";
    };
    watch();
    document.addEventListener("visibilitychange", watch);
    // своё соединение на набор: ждущее отдало бы прежнюю сцену
    const connection = openCity("dev", "measure");
    const stop = () => connection.close();
    signal.addEventListener("abort", stop, { once: true });
    try {
      setStatus(`${set.title}: сборка`);
      const city = measureCity(set.standing, set.gone);
      const loaded = await connection.build(city, `measure/${set.id}`);
      signal.throwIfAborted();
      const { houses, windows, cells } = loaded.scene;
      Object.assign(result, {
        buildMs: Math.round(loaded.ms),
        houses,
        windows,
        cells: cells.length,
        groundBytes: sceneLoad(loaded.scene).groundBytes,
        shadows: !isBig(houses, windows),
      });
      probe = createProbe();
      const next = { set, connection, loaded, probe };
      setLive(next);
      setStatus(`${set.title}: облёт издали`);
      result.far = await measurePass(next, "far", signal);
      setStatus(`${set.title}: облёт вблизи`);
      result.near = await measurePass(next, "near", signal);
      result.firstFrame = next.probe.first;
      device = deviceOf(next.probe.renderer);
    } catch (error) {
      signal.throwIfAborted();
      result.error = error instanceof Error ? error.message : String(error);
    } finally {
      document.removeEventListener("visibilitychange", watch);
      if (hidden) result.invalid.push("вкладка уходила в фон");
      if (probe?.lost) result.invalid.push("был потерян контекст WebGL");
      result.invalid.push(...drawComplaints(result));
      signal.removeEventListener("abort", stop);
      setLive(null);
      connection.close();
    }
    return { result, device };
  }

  async function run(sets: MeasureSet[]) {
    const controller = new AbortController();
    abort.current = controller;
    setRunning(true);
    setReport(null);
    const results: SetResult[] = [];
    let device = deviceOf(null);
    try {
      for (const set of sets) {
        const measured = await measureSet(set, controller.signal);
        results.push(measured.result);
        if (measured.device.pixelRatio) device = measured.device;
        setReport({
          date: new Date().toISOString(),
          userAgent: navigator.userAgent,
          devicePixelRatio: window.devicePixelRatio,
          ...device,
          sets: [...results],
        });
      }
      setRunning(false);
    } catch (error) {
      if (!controller.signal.aborted) throw error;
    }
  }

  if (live)
    return (
      // холст во всё окно, это больше, чем на странице города: число кадров выходит с запасом
      <div data-dev-gallery={devMarker} className="relative h-dvh bg-page">
        <CityScene
          key={live.set.id}
          scene={live.loaded.scene}
          windows={live.connection.windows}
          wheel="pan"
          controls={live.probe.controls}
          onHover={noop}
          onFrame={live.probe.onFrame}
          onDetail={live.probe.onDetail}
        />
        {/* слой поверх холста: случайное касание сдвинуло бы камеру посреди замера */}
        <p role="status" className="absolute inset-0 touch-none p-4 text-sm font-semibold">
          {status}
        </p>
      </div>
    );

  return (
    <main data-dev-gallery={devMarker} className="flex min-h-dvh flex-col gap-4 bg-page p-4">
      <h1 className="text-display-xs">Замер</h1>
      <p className="text-sm text-muted">
        Один набор идёт около минуты. Не сворачивайте вкладку и не трогайте экран, а на телефоне
        заранее увеличьте время до его выключения.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button isDisabled={running} onPress={() => void run(measureSets)}>
          Все наборы подряд
        </Button>
        {measureSets.map((set) => (
          <Button
            key={set.id}
            color="secondary"
            isDisabled={running}
            onPress={() => void run([set])}
          >
            {set.title}
          </Button>
        ))}
      </div>
      {running && <p role="status">{status}</p>}
      {report && (
        // одно касание выделяет весь отчёт: буфер обмена по http на телефоне недоступен
        <pre
          data-testid="report"
          className="overflow-x-auto text-xs whitespace-pre-wrap break-words select-all"
        >
          {reportText(report)}
        </pre>
      )}
    </main>
  );
}
