import type { House, HouseState } from "./city-sketch";

// выдуманный пример для эскиза: настоящие данные появятся вместе с разбором истории
const floorsByRow = [
  [2, 3, 1, 4, 2, 1],
  [1, 5, 3, 2, 3, 2],
  [3, 2, 4, 1, 2, 1],
  [1, 2, 1, 2, 1, 3],
];

const special: Record<string, HouseState> = {
  "1-1": "recent",
  "4-0": "recent",
  "5-2": "new",
  "2-3": "removed",
};

export const sampleCity: House[] = floorsByRow.flatMap((floors, row) =>
  floors.map((count, column) => ({
    column,
    row,
    floors: count,
    state: special[`${column}-${row}`] ?? "steady",
  })),
);
