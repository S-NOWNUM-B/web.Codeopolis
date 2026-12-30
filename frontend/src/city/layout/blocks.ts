import type { District } from "../districts";
import type { Footprint } from "../footprints";
import { fitRect } from "./fit";
import { emptyPlan, grove, type Plan, type Plot } from "./plan";
import {
  area,
  center,
  densify,
  extent,
  inradius,
  longestEdge,
  subdivide,
  type Point,
} from "./polygon";
import { between, seeded, type Random } from "./random";
import { expand, hull, inset, partition, roadNetwork } from "./roads";

interface Lot {
  weight: number;
  footprint?: Footprint;
}

interface Block {
  weight: number;
  lots: Lot[];
}

const roadWidth = 1.3;
// от оси дороги до края квартала
const verge = 1.7;
// ближе этого к краю разрез не проходит, иначе участок уже дома со стороной 1
const depths = { district: 7, block: 4, lot: 2.3 };
// малым участкам и районам нужна площадь с запасом: по одному весу они вырождаются
const smallestLot = 12;
const smallestShare = 0.3;
const smallestDistrict = 80;
// меньшему району парк не по размеру
const parkFrom = 5;
const attempts = 24;

const total = (items: Array<{ weight: number }>) =>
  items.reduce((sum, item) => sum + item.weight, 0);

const lotWeight = ({ side, major, kind }: Footprint) =>
  (side + 0.75) ** 2 * (major ? 1.5 : 1) * (kind === "capitol" ? 1.3 : 1);

// участки района по кварталам в 3–6 домов и один парк между ними
function blocksOf(homes: Footprint[], random: Random, misses: Map<number, number>) {
  const blocks: Block[] = [];
  for (let from = 0; from < homes.length;) {
    const size = 3 + Math.floor(random() * 4);
    const chunk = homes.slice(from, from + size);
    from += size;
    const widest = Math.max(...chunk.map(lotWeight));
    const lots = chunk.map((footprint): Lot => {
      const weight = Math.max(lotWeight(footprint), smallestLot, widest * smallestShare);
      return { footprint, weight: weight * 1.5 ** (misses.get(footprint.building) ?? 0) };
    });
    blocks.push({ lots, weight: total(lots) });
  }
  if (homes.length >= parkFrom) {
    const weight = total(blocks) * between(random, 0.08, 0.16) + 10;
    blocks.splice(Math.floor(random() * (blocks.length + 1)), 0, { lots: [{ weight }], weight });
  }
  return blocks;
}

interface Attempt {
  plan: Plan;
  // здания, дому которых не хватило участка
  tight: number[];
  // район выродился или город не разрезался: одними участками это не исправить
  collapsed: boolean;
  cause?: unknown;
}

// кварталы неправильной формы, прямые разрезы затем изгибаются общим искажением
function build(
  districts: District[],
  footprints: Footprint[],
  name: string,
  growth: number,
  misses: Map<number, number>,
): Attempt {
  const plan = emptyPlan();
  const tight: number[] = [];
  let collapsed = false;
  const random = seeded(name, "blocks");

  const quarters = districts.map((district, index) => {
    const homes = district.members.flatMap((building) => footprints[building] ?? []);
    const blocks = blocksOf(homes, seeded(name, district.path), misses);
    return { index, district, blocks, weight: Math.max(total(blocks), smallestDistrict) };
  });

  const radius = Math.sqrt((total(quarters) * 1.45 * 1.25 ** growth) / Math.PI);
  const phase = random() * Math.PI * 2;
  // контур служит кольцевой дорогой, выпуклость гарантирует, что разрезы не выйдут наружу
  const ring = hull(
    Array.from({ length: 15 }, (_, index): Point => {
      const angle = (index / 15) * Math.PI * 2;
      const reach =
        radius * (1.08 + 0.14 * Math.sin(angle * 2 + phase) + between(random, -0.05, 0.08));
      return [Math.cos(angle) * reach, Math.sin(angle) * reach];
    }),
  );

  const [p1, p2, p3, p4] = [random() * 6, random() * 6, random() * 6, random() * 6];
  const bend = radius * 0.085;
  // мелкая волна ограничена: на большом городе она сжимала бы отступ кварталов уже дороги
  const ripple = Math.min(bend * 0.4, 0.9);
  const warp = ([x, z]: Point): Point => [
    x + bend * Math.sin(z / (radius * 0.2) + p1) + ripple * Math.sin(z / 5.5 + p2),
    z + bend * Math.sin(x / (radius * 0.23) + p3) + ripple * Math.sin(x / 6 + p4),
  ];
  const curve = (polygon: Point[]) => densify(polygon).map(warp);

  plan.surfaces.push({ points: curve(expand(ring, 2.6)), bottom: -2, top: 0, ground: "base" });

  let network;
  try {
    network = partition(ring, quarters, random, depths.district);
  } catch (cause) {
    return { plan, tight, collapsed: true, cause };
  }
  const { cells, cuts, nodes } = network;

  const { edges, degree } = roadNetwork(ring, cuts, nodes);
  const level = 0.06;
  for (const [from, to] of edges) {
    const count = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 1.6));
    const line = Array.from({ length: count + 1 }, (_, step): Point => {
      // концы берутся из узлов без пересчёта, чтобы стыки совпадали точно
      if (step === 0) return from;
      if (step === count) return to;
      const t = step / count;
      return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
    }).map(warp);
    const trim = (node: Point) => ((degree.get(node) ?? 0) > 2 ? roadWidth * 0.8 : 0);
    plan.roads.push({
      points: line.map(([x, z]) => [x, level, z]),
      width: roadWidth,
      trim: [trim(from), trim(to)],
    });
  }
  for (const node of degree.keys()) {
    const [x, z] = warp(node);
    plan.junctions.push({ x, y: level, z, radius: roadWidth / 2 });
  }

  // дом ставится внутрь уже изогнутого участка; null значит, что не влез даже со стороной 1
  const house = (footprint: Footprint, ground: Point[]): Plot | null => {
    if (ground.length < 3) return null;
    const spot = center(ground);
    const reach = inradius(ground, spot);
    const angle = longestEdge(ground);
    const [x, z] = warp(spot);
    const [ax, az] = warp([spot[0] + Math.cos(angle), spot[1] + Math.sin(angle)]);
    const turned = Math.atan2(az - z, ax - x);
    const width = Math.min(footprint.side * 1.15, extent(ground, angle) * 0.82, reach * 2.3);
    const across = extent(ground, angle + Math.PI / 2);
    const depth = Math.min(footprint.side, across * 0.82, reach * 1.6);
    const rect = fitRect(curve(ground), [x, z], [width, depth], turned);
    return rect && { ...footprint, ...rect, y: 0.35, angle: turned };
  };

  for (const [quarter, cell] of cells) {
    const local = seeded(name, quarter.district.path, "lots");
    const region = inset(cell, verge);
    if (region.length < 3) {
      collapsed = true;
      continue;
    }
    const [lx, lz] = warp(center(region));
    plan.labels.push({ text: quarter.district.label, district: quarter.index, x: lx, y: 7, z: lz });

    for (const [block, shape] of subdivide(region, quarter.blocks, local, 1.7, depths.block)) {
      const isPark = block.lots.every((lot) => !lot.footprint);
      // выродившийся квартал не рисуется, а его дома ниже попадают в тесные
      if (shape.length >= 3)
        plan.surfaces.push({
          points: curve(shape),
          bottom: 0,
          top: 0.35,
          ground: isPark ? "park" : "block",
          district: quarter.index,
        });
      if (isPark) {
        if (shape.length < 3) continue;
        const inside = center(shape);
        const reach = inradius(shape, inside);
        const count = Math.round(area(shape) / 3.5);
        // не через push(...): большой парк не помещается в аргументы вызова
        for (const tree of grove(local, warp(inside), reach * 1.05, 0.35, count))
          plan.trees.push(tree);
        continue;
      }
      for (const [{ footprint }, ground] of subdivide(shape, block.lots, local, 0.45, depths.lot)) {
        if (!footprint) continue;
        const plot = house(footprint, ground);
        if (!plot) {
          tight.push(footprint.building);
          continue;
        }
        plan.plots.push(plot);
        const spot = center(ground);
        const free = inradius(ground, spot) - Math.max(plot.width, plot.depth) / 2;
        if (free > 0.3 || local() < 0.3) {
          const [cx, cz] = ground[Math.floor(local() * ground.length)] ?? spot;
          const corner = warp([cx + (spot[0] - cx) * 0.15, cz + (spot[1] - cz) * 0.15]);
          for (const tree of grove(local, corner, 0.2, 0.35, 1)) plan.trees.push(tree);
        }
      }
    }
  }

  plan.radius = radius * 1.2 + 2.6;
  return { plan, tight, collapsed };
}

export function layoutBlocks(districts: District[], footprints: Footprint[], name: string): Plan {
  const misses = new Map<number, number>();
  let growth = 0;
  let failure: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const { plan, tight, collapsed, cause } = build(districts, footprints, name, growth, misses);
    failure = cause;
    if (!collapsed && tight.length === 0) {
      // пропавшее здание не заметно на карте, поэтому это ошибка, а не неполный город
      if (plan.plots.length !== footprints.length)
        throw new Error("участок достался не всем зданиям");
      plan.plots.sort((a, b) => a.building - b.building);
      return plan;
    }
    for (const building of tight) misses.set(building, (misses.get(building) ?? 0) + 1);
    // сначала растут только тесные участки, весь город лишь когда это не помогает
    if (collapsed || attempt >= 5) growth++;
  }
  throw new Error("город не разложился", { cause: failure });
}
