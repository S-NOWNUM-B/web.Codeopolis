// расчёты замера без React и WebGL, поэтому проверяются в Node
import type { SceneData } from "@/city/scene/build";
import { cellsFor, type Detail, isBig } from "@/city/scene/cells";

export const measureSets = [
  { id: "5000", title: "5 000", standing: 5000, gone: 0 },
  { id: "20000", title: "20 000", standing: 20_000, gone: 0 },
  { id: "20000-30000", title: "20 000 и 30 000 снесённых", standing: 20_000, gone: 30_000 },
  { id: "4500-45000", title: "4 500 и 45 000 снесённых", standing: 4500, gone: 45_000 },
];
export type MeasureSet = (typeof measureSets)[number];

export type Pass = "far" | "near";

export interface DetailState {
  level: Detail;
  cells: number;
  windows: number;
}

export interface Stats {
  frames: number;
  meanMs: number;
  fps: number;
  p95Ms: number;
  worstMs: number;
}

export interface Draws {
  calls: number;
  triangles: number;
}

export interface PassResult {
  stats: Stats | null;
  warmupWorstMs: number;
  level: Detail | null;
  cells: number;
  windows: number;
  complaint: string | null;
  calls: number;
  triangles: number;
  // сколько кадров three нарисовал за интервалы замера
  drawnFrames: number;
  // кадр с расчётом теней, когда набор полный и подписи показаны
  full: Draws | null;
  instanceBytes: number;
  idleFrames: number;
}

export interface SetResult {
  id: string;
  title: string;
  error?: string;
  // причины, по которым числам нельзя верить; пусто у годного замера
  invalid: string[];
  buildMs: number;
  houses: number;
  windows: number;
  cells: number;
  groundBytes: number;
  shadows: boolean;
  firstFrame: Draws | null;
  far: PassResult | null;
  near: PassResult | null;
}

export interface Report {
  date: string;
  userAgent: string;
  gpu: string;
  devicePixelRatio: number;
  pixelRatio: number;
  canvas: { width: number; height: number };
  sets: SetResult[];
}

const tenth = (value: number) => Math.round(value * 10) / 10;

export function frameStats(intervals: number[]): Stats | null {
  if (intervals.length === 0) return null;
  const sorted = intervals.toSorted((a, b) => a - b);
  const mean = sorted.reduce((sum, value) => sum + value, 0) / sorted.length;
  return {
    frames: sorted.length,
    meanMs: tenth(mean),
    fps: tenth(1000 / mean),
    p95Ms: tenth(sorted[Math.ceil(sorted.length * 0.95) - 1] ?? 0),
    worstMs: tenth(sorted.at(-1) ?? 0),
  };
}

type Counted = Pick<SceneData, "houses" | "windows" | "cells">;

export const levelFor = ({ houses, windows }: Omit<Counted, "cells">, pass: Pass): Detail =>
  isBig(houses, windows) ? pass : "all";

// что холст обязан показать: камера смотрит в центр города
export function expectedDetail(scene: Counted, pass: Pass): DetailState {
  const level = levelFor(scene, pass);
  const chosen = cellsFor(level, scene.cells, 0, 0);
  const windows = chosen.reduce((sum, at) => sum + (scene.cells[at]?.windows ?? 0), 0);
  return { level, cells: chosen.length, windows };
}

// при отказе клетки холст сообщает о том, что есть, поэтому полноту проверяет страница
export function detailComplaint(expected: DetailState, actual: DetailState | null) {
  if (!actual) return "набор клеток не пришёл";
  if (actual.cells === expected.cells && actual.windows === expected.windows) return null;
  return `набор неполный: клеток ${actual.cells} из ${expected.cells}, окон ${actual.windows} из ${expected.windows}`;
}

const passes = (set: SetResult) =>
  [
    ["издали", set.far],
    ["вблизи", set.near],
  ] as const;

// интервалы считает rAF страницы: они идут, даже когда three ничего не рисует
export function drawComplaints(set: SetResult) {
  return passes(set).flatMap(([name, pass]) => {
    const frames = pass?.stats?.frames ?? 0;
    // запас на кадр-другой у краёв замера
    if (!pass || pass.drawnFrames >= frames * 0.9) return [];
    return [`${name}: нарисовано ${pass.drawnFrames} кадров из ${frames}`];
  });
}

export function sceneLoad({ forms, trees, ground }: SceneData) {
  const lists = [...Object.values(forms), ...Object.values(trees)];
  const { position, normal, index } = ground;
  return {
    instances: lists.reduce((sum, { plot }) => sum + plot.length, 0),
    // цвета вершин добавляет главный поток: по 6 байт
    groundBytes:
      position.byteLength + normal.byteLength + index.byteLength + (position.length / 3) * 6,
  };
}

const megabytes = (bytes: number) => (bytes / 1e6).toFixed(1);

const rows: Array<[string, (pass: PassResult) => string | number]> = [
  ["уровень", (pass) => pass.level ?? "нет"],
  ["клетки", (pass) => pass.cells],
  ["окна", (pass) => pass.windows],
  ["набор", (pass) => (pass.complaint ? "НЕПОЛНЫЙ" : "полный")],
  ["кадров в секунду", (pass) => pass.stats?.fps ?? "нет"],
  ["средний кадр, мс", (pass) => pass.stats?.meanMs ?? "нет"],
  ["95 % кадров, мс", (pass) => pass.stats?.p95Ms ?? "нет"],
  ["худший кадр, мс", (pass) => pass.stats?.worstMs ?? "нет"],
  ["прогрев, худший, мс", (pass) => pass.warmupWorstMs],
  ["нарисовано кадров", (pass) => pass.drawnFrames],
  ["вызовы, макс.", (pass) => pass.calls],
  ["треугольники, макс.", (pass) => pass.triangles],
  ["экземпляры, МБ", (pass) => megabytes(pass.instanceBytes)],
  ["кадры в покое", (pass) => pass.idleFrames],
];

function setText(set: SetResult) {
  const lines = [`## ${set.title}`];
  if (set.invalid.length) lines.push(`НЕДЕЙСТВИТЕЛЕН: ${set.invalid.join("; ")}`);
  if (set.error) return [...lines, `ошибка: ${set.error}`].join("\n");
  const first = set.firstFrame;
  const shadows = set.shadows ? "с тенями" : "без теней";
  lines.push(
    `сборка ${set.buildMs} мс, домов ${set.houses}, окон ${set.windows}, клеток ${set.cells}`,
    `земля ${megabytes(set.groundBytes)} МБ`,
    `первый кадр (${shadows}, ещё без окон и подписей): вызовов ${first?.calls ?? "нет"}, треугольников ${first?.triangles ?? "нет"}`,
    "",
    "| показатель | издали | вблизи |",
    "| --- | --- | --- |",
  );
  for (const [name, value] of rows)
    lines.push(
      `| ${name} | ${set.far ? value(set.far) : "нет"} | ${set.near ? value(set.near) : "нет"} |`,
    );
  for (const [name, pass] of passes(set)) {
    lines.push(
      `${name}: кадр ${shadows}, всё в кадре: вызовов ${pass?.full?.calls ?? "нет"}, треугольников ${pass?.full?.triangles ?? "нет"}`,
    );
    if (pass?.complaint) lines.push(`${name}: ${pass.complaint}`);
  }
  return lines.join("\n");
}

export function reportText(report: Report) {
  const { canvas, devicePixelRatio, pixelRatio, gpu, date, userAgent } = report;
  return [
    "# Замер Codeopolis",
    date,
    userAgent,
    `видеокарта: ${gpu}`,
    `холст ${canvas.width}x${canvas.height}, devicePixelRatio ${devicePixelRatio}, рендер ${pixelRatio}`,
    ...report.sets.flatMap((set) => ["", setText(set)]),
    "",
    "```json",
    JSON.stringify(report),
    "```",
  ].join("\n");
}
