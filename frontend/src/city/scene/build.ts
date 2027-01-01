// история репозитория в данные сцены: считается в воркере, без React и DOM
import { stateAt, valueAt, type City } from "../history";
import type { Plan, Plot } from "../layout/plan";
import { planCity } from "../planCity";
import { cellsOf, type Cell } from "./cells";
import { building } from "./forms";
import { groundOf, treesOf, type Ground } from "./ground";
import { collector, type Collector, type Instances, type Shape, type Windows } from "./sink";

// floors 0: не стоит
export interface States {
  floors: Uint8Array;
  recent: Uint8Array;
  value: Int32Array;
}

export interface SceneData {
  // прочее в плане главному потоку не нужно
  plan: Pick<Plan, "plots" | "labels" | "radius">;
  states: States;
  forms: Record<Shape, Instances>;
  ground: Ground;
  trees: ReturnType<typeof treesOf>;
  // по участкам, над участком без его высоты y; у газона 0
  heights: Float32Array;
  cells: Cell[];
  houses: number;
  windows: number;
}

function put(sink: Collector, index: number, plot: Plot, states: States, seed: string) {
  sink.begin(index, plot);
  const floors = states.floors[index] ?? 0;
  if (floors > 0) building(plot, { floors, recent: states.recent[index] === 1 }, seed, sink);
  else sink.put("box", "lawn", 0, 0, 0, plot.width, 0.02, plot.depth);
}

// до самого края земли: контур вытянут и изогнут, и радиус раскладки меньше на десятую долю
function reachOf({ surfaces }: Plan) {
  let reach = 0;
  for (const { ground, points } of surfaces)
    if (ground === "base") for (const [x, z] of points) reach = Math.max(reach, Math.hypot(x, z));
  return reach;
}

// вынесена из buildScene: функция внутри держала бы в памяти воркера и черновики всей сборки
function windowsFrom(members: Uint32Array[], plots: Plot[], states: States, seed: string) {
  return (cell: number): Windows => {
    const near = collector({ windows: true });
    for (const index of members[cell] ?? []) {
      const plot = plots[index];
      if (plot) put(near, index, plot, states, seed);
    }
    return near.windowResult();
  };
}

export function buildScene(
  city: City,
  name: string,
): { scene: SceneData; windowsOf: (cell: number) => Windows } {
  const plan = planCity(city, name);
  const seed = name.toLowerCase();
  const step = city.steps.length - 1;
  const count = plan.plots.length;
  const states: States = {
    floors: new Uint8Array(count),
    recent: new Uint8Array(count),
    value: new Int32Array(count),
  };
  plan.plots.forEach((plot, index) => {
    const history = city.buildings[plot.building];
    if (!history) return;
    states.value[index] = valueAt(history, step) ?? 0;
    const state = stateAt(history, step);
    if (state.status !== "standing") return;
    states.floors[index] = state.floors;
    states.recent[index] = state.recent ? 1 : 0;
  });

  const sink = collector();
  const heights = new Float32Array(count);
  const windows = new Uint32Array(count);
  let houses = 0;
  let total = 0;
  plan.plots.forEach((plot, index) => {
    put(sink, index, plot, states, seed);
    if (!states.floors[index]) return;
    houses++;
    heights[index] = sink.height();
    windows[index] = sink.windows();
    total += sink.windows();
  });
  const cells = cellsOf(plan.plots, states.floors, windows);

  // копии для окон: массивы сцены уходят из воркера без копирования и здесь пустеют
  const plots = plan.plots.slice();
  const kept: States = {
    floors: states.floors.slice(),
    recent: states.recent.slice(),
    value: states.value.slice(),
  };
  const members = cells.map((cell) => cell.plots.slice());

  return {
    scene: {
      plan: { plots: plan.plots, labels: plan.labels, radius: reachOf(plan) },
      states,
      forms: sink.result(),
      ground: groundOf(plan),
      trees: treesOf(plan, seed),
      heights,
      cells,
      houses,
      windows: total,
    },
    windowsOf: windowsFrom(members, plots, kept, seed),
  };
}
