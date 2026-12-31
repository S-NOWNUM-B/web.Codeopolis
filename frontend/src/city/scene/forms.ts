// из каких деталей состоит дом
import type { Plot } from "../layout/plan";
import { between, seeded, type Random } from "../layout/random";
import type { Glow, Sink } from "./sink";

const storey = 0.55;
// на столько деталь может выйти за участок: проезд между соседями 0,45
const reach = 0.2;
const quarter = Math.PI / 2;

interface Style {
  sink: Sink;
  random: Random;
  // отдельный генератор: число окон зависит от этажей, а выросший дом не должен менять крышу
  light: Random;
  recent: boolean;
}

// у недавно изменённых окна горят всегда, у остальных часть только вечером
function glaze(style: Style, x: number, y: number, z: number, w: number, turn: number) {
  const chance = style.light();
  let glow: Glow = "glass";
  if (style.recent && chance < 0.8) glow = "lit";
  if (!style.recent && chance < 0.12) glow = "evening";
  style.sink.window(glow, x, y, z, w, 0.28, turn);
}

// лампы и витрины общественных зданий: светятся по тому же правилу, что окна
function lamp(
  { sink, recent }: Style,
  shape: "box" | "pyramid",
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  if (!recent) sink.put(shape, "glass", x, y, z, w, h, d);
  else sink.put(shape === "box" ? "litBox" : "litPyramid", "lit", x, y, z, w, h, d);
}

function windows(style: Style, w: number, d: number, base: number, floors: number, z = 0, x = 0) {
  const sides = [
    { length: w, turn: 0, at: (u: number) => [x + u, z + d / 2 + 0.012] },
    { length: w, turn: Math.PI, at: (u: number) => [x + u, z - d / 2 - 0.012] },
    { length: d, turn: quarter, at: (u: number) => [x + w / 2 + 0.012, z + u] },
    { length: d, turn: -quarter, at: (u: number) => [x - w / 2 - 0.012, z + u] },
  ] as const;
  for (const side of sides) {
    const count = Math.max(1, Math.floor(side.length / 0.62));
    for (let level = 0; level < floors; level++)
      for (let index = 0; index < count; index++) {
        const u = ((index + 0.5) / count - 0.5) * side.length;
        const [px = 0, pz = 0] = side.at(u);
        glaze(style, px, base + level * storey + 0.15, pz, 0.24, side.turn);
      }
  }
}

function house(style: Style, w: number, d: number, floors: number) {
  const { sink, random } = style;
  const h = floors * storey + 0.1;
  const pick = random();
  const door = () => sink.put("smallBox", "trunk", -w * 0.18, 0, d / 2, 0.28, 0.42, 0.06);

  if (floors >= 7 && pick < 0.4) {
    // ступенчатая башня с антенной
    const low = Math.ceil(floors * 0.55);
    const mid = Math.ceil(floors * 0.3);
    const top = Math.max(1, floors - low - mid);
    let y = 0;
    [low, mid, top].forEach((count, level) => {
      const scale = 1 - level * 0.22;
      sink.put("box", "wall", 0, y, 0, w * scale, count * storey, d * scale);
      windows(style, w * scale, d * scale, y, count);
      y += count * storey;
      sink.put("box", "roof", 0, y, 0, w * scale + 0.14, 0.14, d * scale + 0.14);
      y += 0.14;
    });
    sink.put("smallCylinder", "trim", 0, y, 0, 0.1, 1.3, 0.1);
  } else if (floors >= 4 && pick > 0.68) {
    // круглая башня с конусом или куполом
    const radius = Math.min(w, d) / 2;
    sink.put("cylinder", "wall", 0, 0, 0, radius * 2, h, radius * 2);
    for (let level = 0; level < floors; level++)
      for (let side = 0; side < 8; side++) {
        const turn = (side / 8) * Math.PI * 2;
        const x = Math.sin(turn) * radius * 1.005;
        const z = Math.cos(turn) * radius * 1.005;
        glaze(style, x, level * storey + 0.2, z, radius * 0.36, turn);
      }
    if (random() < 0.5) {
      const eaves = Math.min(radius * 1.18, radius + reach) * 2;
      sink.put("cone", "roof", 0, h, 0, eaves, radius * 1.5, eaves);
    } else {
      const cap = Math.min(radius * 1.04, radius + reach);
      sink.put("dome", "roof", 0, h, 0, cap * 2, cap, cap * 2);
      sink.put("smallCylinder", "trim", 0, h, 0, 0.04, radius + 0.5, 0.04);
    }
  } else if (pick < 0.3) {
    sink.put("box", "wall", 0, 0, 0, w, h, d * 0.92);
    windows(style, w, d * 0.92, 0, floors);
    sink.put("gable", "roof", 0, h, 0, w + 0.18, Math.min(1.3, d * 0.45), d * 0.92 + 0.22);
    sink.put("smallBox", "trunk", w * 0.25, h + 0.15, -d * 0.18, 0.22, 0.6, 0.22);
    door();
  } else if (pick < 0.5) {
    sink.put("box", "wall", 0, 0, 0, w, h, d);
    windows(style, w, d, 0, floors);
    sink.put("pyramid", "roof", 0, h, 0, w + 0.2, Math.min(1.4, w * 0.45), d + 0.2);
    door();
  } else if (pick < 0.68 && w > 1.8 && floors < 4) {
    // дом буквой Г: две части разной высоты
    sink.put("box", "wall", 0, 0, -d * 0.22, w, h, d * 0.55);
    windows(style, w, d * 0.55, 0, floors, -d * 0.22);
    sink.put("gable", "roof", 0, h, -d * 0.22, w + 0.16, d * 0.3, d * 0.55 + 0.16);
    sink.put("box", "wall", -w * 0.27, 0, d * 0.25, w * 0.45, h * 0.75, d * 0.5);
    sink.put(
      "pyramid",
      "roof",
      -w * 0.27,
      h * 0.75,
      d * 0.25,
      w * 0.45 + 0.14,
      0.5,
      d * 0.5 + 0.14,
    );
  } else {
    // плоская крыша с бортиком и надстройками
    sink.put("box", "wall", 0, 0, 0, w, h, d);
    windows(style, w, d, 0, floors);
    sink.put("box", "roof", 0, h, 0, w + 0.12, 0.2, d + 0.12);
    sink.put("smallBox", "trim", w * 0.18, h + 0.2, -d * 0.12, w * 0.3, 0.3, d * 0.3);
    if (random() < 0.5)
      sink.put("smallCylinder", "trunk", -w * 0.22, h + 0.2, d * 0.18, 0.44, 0.42, 0.44);
    door();
  }
}

function stadium(style: Style, w: number, d: number) {
  const { sink } = style;
  const rx = w / 2;
  const rz = Math.min(d / 2, rx * 0.76);
  // на ужатом участке полю и разметке места внутри трибун не остаётся
  if (rz > 0.5) sink.put("cylinder", "field", 0, 0, 0, (rx - 0.5) * 2, 0.14, (rz - 0.5) * 2);
  if (rz > 0.6) sink.put("smallBox", "trim", 0, 0.14, 0, 0.05, 0.02, (rz - 0.6) * 2);
  sink.put("ring", "wall", 0, 0, 0, w, 1.25, rz * 2);
  sink.put("ring", "trim", 0, 0, 0, w - 0.6, 0.62, (rz - 0.3) * 2);
  sink.put("rim", "roof", 0, 1.25, 0, w + 0.28, 0.14, (rz + 0.14) * 2);
  for (const [sx, sz] of [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ] as const) {
    const x = sx * rx * 0.76;
    const z = sz * rz * 0.76;
    sink.put("mast", "trim", x, 0, z, 0.16, 2.9, 0.16);
    lamp(style, "box", x, 2.9, z, 0.5, 0.26, 0.26);
  }
}

function sportsHall(style: Style, w: number, d: number) {
  const { sink } = style;
  const radius = d * 0.48;
  sink.put("box", "wall", 0, 0, 0, w, 0.55, d * 0.96);
  sink.put("vault", "roof", 0, 0.55, 0, w * 0.96, radius, radius * 2);
  for (const x of [-0.24, 0.24])
    sink.put("smallBox", "trim", x * w, 0.55 + radius - 0.04, 0, 0.12, 0.08, radius * 2.04);
  windows(style, w, d * 0.96, 0, 1);
}

// открытая площадка с трибуной, чтобы район тестов не состоял из одинаковых ангаров
function court(style: Style, w: number, d: number) {
  const { sink } = style;
  sink.put("box", "field", 0, 0, d * 0.17, w, 0.12, d * 0.66);
  sink.put("smallBox", "trim", 0, 0.12, d * 0.17, 0.05, 0.02, d * 0.6);
  for (const x of [-0.46, 0.46])
    sink.put("smallBox", "trim", x * w, 0.12, d * 0.17, 0.06, 0.4, d * 0.24);
  [0.28, 0.56, 0.84].forEach((height, step) =>
    sink.put(
      "box",
      step % 2 ? "trim" : "wall",
      0,
      0,
      -d * (0.21 + step * 0.11),
      w,
      height,
      d * 0.11,
    ),
  );
  sink.put("box", "roof", 0, 1.35, -d * 0.32, Math.min(w * 1.06, w + reach * 2), 0.1, d * 0.4);
  lamp(style, "box", 0, 1.3, -d * 0.12 + 0.03, w * 0.9, 0.14, 0.06);
  for (const x of [-0.46, 0.46])
    sink.put("smallCylinder", "trim", x * w, 0, -d * 0.47, 0.08, 1.35, 0.08);
}

function columns({ sink }: Style, count: number, w: number, h: number, y: number, z: number) {
  for (let index = 0; index < count; index++) {
    const x = (index / (count - 1) - 0.5) * w;
    sink.put("column", "stone", x, y, z, 0.24, h, 0.24);
  }
}

function library(style: Style, w: number, d: number, major: boolean) {
  const { sink } = style;
  const h = major ? 1.55 : 0.95;
  const body = d * 0.6;
  sink.put("box", "stone", 0, 0, 0, w, 0.16, d);
  sink.put("box", "stone", 0, 0.16, 0, w * 0.92, 0.16, d * 0.9);
  sink.put("box", "wall", 0, 0.32, -d * 0.12, w * 0.82, h, body);
  sink.put("box", "stone", 0, 0.32 + h, 0, w * 0.9, 0.18, d * 0.86);
  // фронтон смотрит на улицу, поэтому конёк повёрнут поперёк
  sink.put("gable", "roof", 0, 0.5 + h, 0, d * 0.9, major ? 0.95 : 0.6, w * 0.92, quarter);
  columns(style, major ? 7 : 3, w * 0.76, h, 0.32, d * 0.32);
  windows(style, w * 0.82, body, 0.45, major ? 2 : 1, -d * 0.12);
}

function awning({ sink }: Style, w: number, y: number, z: number) {
  const count = Math.max(4, Math.round(w / 0.42));
  for (let index = 0; index < count; index++) {
    const x = ((index + 0.5) / count - 0.5) * w;
    sink.put("smallBox", index % 2 ? "trim" : "roof", x, y, z, w / count, 0.1, 0.5);
  }
}

function mall(style: Style, w: number, d: number) {
  const { sink } = style;
  sink.put("box", "wall", 0, 0, -d * 0.06, w, 1.25, d * 0.82);
  sink.put("box", "trim", 0, 1.25, -d * 0.06, w + 0.12, 0.2, d * 0.82 + 0.12);
  sink.put("box", "roof", 0, 1.45, d * 0.3, w * 0.5, 0.65, 0.14);
  sink.put("smallBox", "trim", 0, 1.72, d * 0.31, w * 0.34, 0.14, 0.16);
  for (const x of [-0.27, 0, 0.27])
    lamp(style, "pyramid", x * w, 1.45, -d * 0.14, w * 0.2, 0.4, d * 0.36);
  lamp(style, "box", 0, 0.11, d * 0.35 + 0.012, w * 0.8, 0.5, 0.02);
  awning(style, w * 0.9, 0.72, Math.min(d * 0.35 + 0.2, d / 2 + reach - 0.25));
}

function stall(style: Style, w: number, d: number) {
  const { sink } = style;
  sink.put("box", "wall", 0, 0, -d * 0.1, w * 0.8, 0.5, d * 0.5);
  for (const x of [-0.42, 0.42])
    for (const z of [-0.36, 0.36])
      sink.put("smallCylinder", "trunk", x * w, 0, z * d, 0.08, 1.05, 0.08);
  for (let index = 0; index < 5; index++) {
    const x = ((index + 0.5) / 5 - 0.5) * w;
    sink.put("gable", index % 2 ? "trim" : "roof", x, 1.05, 0, w / 5, 0.45, d * 0.9);
  }
  lamp(style, "box", 0, 1, d * 0.45 + 0.03, w * 0.9, 0.14, 0.06);
}

// ратуша района: тот же силуэт с куполом, что у капитолия, но скромнее
function townHall(style: Style, w: number, d: number) {
  const { sink } = style;
  const side = Math.min(w, d);
  const z = -d * 0.08;
  sink.put("box", "stone", 0, 0, 0, w, 0.14, d);
  sink.put("box", "wall", 0, 0.14, z, w * 0.9, 1.1, d * 0.78);
  sink.put("box", "stone", 0, 1.24, z, w * 0.96, 0.16, d * 0.84);
  sink.put("cylinder", "stone", 0, 1.4, z, side * 0.52, 0.45, side * 0.52);
  sink.put("dome", "roof", 0, 1.85, z, side * 0.58, side * 0.29 * 1.15, side * 0.58);
  sink.put("smallCylinder", "dome", 0, 1.85 + side * 0.31, z, 0.1, 0.6, 0.1);
  columns(style, 4, w * 0.6, 1.1, 0.14, d * 0.38);
  windows(style, w * 0.9, d * 0.78, 0.2, 2, z);
}

function capitol(style: Style, w: number, d: number) {
  const { sink } = style;
  const z = -d * 0.08;
  const plinth = (size: number, share: number) => Math.min(size * share, size + reach * 2);
  sink.put("box", "stone", 0, 0, 0, plinth(w, 1.06), 0.22, plinth(d, 1.04));
  sink.put("box", "stone", 0, 0.22, 0, w * 0.98, 0.22, d * 0.94);
  sink.put("box", "stone", 0, 0.44, z, w * 0.5, 2.1, d * 0.66);
  sink.put("box", "trim", 0, 2.54, 0, w * 0.54, 0.22, d * 0.86);
  sink.put("gable", "stone", 0, 2.76, d * 0.28, d * 0.3, 0.75, w * 0.52, quarter);
  for (const x of [-0.37, 0.37]) {
    sink.put("box", "stone", x * w, 0.44, z, w * 0.26, 1.35, d * 0.56);
    sink.put("box", "wall", x * w, 1.79, z, w * 0.29, 0.22, d * 0.62);
    sink.put("dome", "dome", x * w, 2.01, z, w * 0.16, w * 0.08, w * 0.16);
    windows(style, w * 0.26, d * 0.56, 0.6, 2, z, x * w);
  }
  columns(style, 6, w * 0.44, 2.1, 0.44, d * 0.34);
  // барабан и колоннада считаются от меньшей стороны: на вытянутом участке они не свисают
  const radius = Math.min(w, d) * 0.17;
  const cap = radius * 1.04;
  const rise = radius * 1.28;
  sink.put("cylinder", "stone", 0, 2.76, z, radius * 2, 1.2, radius * 2);
  sink.put("cylinder", "trim", 0, 3.96, z, radius * 2.28, 0.16, radius * 2.28);
  sink.put("dome", "dome", 0, 4.12, z, cap * 2, cap * 1.25, cap * 2);
  sink.put("cylinder", "stone", 0, 4.1 + rise, z, 0.48, 0.6, 0.48);
  sink.put("dome", "dome", 0, 4.7 + rise, z, 0.6, 0.39, 0.6);
  sink.put("smallCylinder", "trim", 0, 4.95 + rise, z, 0.05, 1.5, 0.05);
  sink.put(
    "smallBox",
    "roof",
    Math.min(0.4, w / 2 + reach - 0.375),
    5.95 + rise,
    z,
    0.75,
    0.42,
    0.04,
  );
  for (let index = 0; index < 12; index++) {
    const turn = (index / 12) * Math.PI * 2;
    const x = Math.cos(turn) * radius * 1.07;
    const at = Math.sin(turn) * radius * 1.07 + z;
    sink.put("smallCylinder", "trim", x, 2.76, at, 0.14, 1.2, 0.14);
  }
}

export function building(
  plot: Plot,
  state: { floors: number; recent: boolean },
  seed: string,
  sink: Sink,
) {
  const { path, kind, major, width, depth } = plot;
  const style: Style = {
    sink,
    random: seeded(seed, path, "building"),
    light: seeded(seed, path, "night"),
    recent: state.recent,
  };
  const { random } = style;
  // порядок чисел важен: сначала краски, потом форма
  sink.tint(random(), random(), random());

  if (kind === "stadium")
    if (major) stadium(style, width, depth);
    else if (random() < 0.55) court(style, width, depth);
    else sportsHall(style, width, depth * between(random, 0.8, 1));
  else if (kind === "library") library(style, width, depth, major);
  else if (kind === "mall")
    if (major) mall(style, width, depth);
    else stall(style, width, depth);
  else if (kind === "capitol")
    if (major) capitol(style, width, depth);
    else townHall(style, width, depth);
  else house(style, width, depth, Math.max(1, state.floors));
}
