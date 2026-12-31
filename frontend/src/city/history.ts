export interface CityBuilding {
  paths: Array<[step: number, path: string]>;
  events: Array<[step: number, value: number]>;
}

export interface City {
  authors: string[];
  steps: Array<[time: number, authors: number[], renamesIncomplete: boolean]>;
  buildings: CityBuilding[];
}

export const REMOVED = -1;
export const BINARY = -2;
export const UNCOUNTED = -3;

export interface FileRecord {
  building: number;
  path: string;
  lines: number;
  standing: boolean;
}

export type State =
  | { status: "empty" }
  | { status: "demolished" }
  | { status: "standing"; floors: number; recent: boolean };

export function recordsOf(city: City): FileRecord[] {
  return city.buildings.map(({ paths, events }, building) => {
    let lines = 0;
    // отрицательные значения это признаки, а не строки: от нуля они максимум не сдвигают
    for (const [, value] of events) lines = Math.max(lines, value);
    const last = events.at(-1)?.[1];
    return {
      building,
      path: paths.at(-1)?.[1] ?? "",
      lines,
      standing: last !== undefined && last !== REMOVED,
    };
  });
}

export function valueAt({ events }: CityBuilding, step: number): number | undefined {
  return events.findLast(([at]) => at <= step)?.[1];
}

export function stateAt(building: CityBuilding, step: number): State {
  // разбор пишет события по возрастанию шага, поэтому действует последнее из не позже шага
  const event = building.events.findLast(([at]) => at <= step);
  if (!event) return { status: "empty" };
  const [at, value] = event;
  if (value === REMOVED) return { status: "demolished" };
  // нижняя граница 1 даёт один этаж пустому, двоичному и файлу без подсчёта строк
  const floors = Math.round(Math.max(value, 1) ** 0.52 / 2.2);
  return { status: "standing", floors: Math.max(1, Math.min(12, floors)), recent: at >= step - 1 };
}
