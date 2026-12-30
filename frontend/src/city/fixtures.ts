// искусственные города и история этого репозитория: только для тестов
import { BINARY, REMOVED, type City, type CityBuilding } from "./history";
import { seeded } from "./layout/random";
import repo from "./repo.fixture.json";

export const repoCity = repo as unknown as City;

export const cityOf = (buildings: CityBuilding[]): City => ({
  authors: [],
  steps: [
    [0, [], false],
    [1, [], false],
  ],
  buildings,
});

export const file = (path: string, lines = 10): CityBuilding => ({
  paths: [[0, path]],
  events: [[0, lines]],
});

export const gone = (path: string, lines = 10): CityBuilding => ({
  paths: [[0, path]],
  events: [
    [0, lines],
    [1, REMOVED],
  ],
});

export const folder = (name: string, count: number) =>
  Array.from({ length: count }, (_, index) => file(name ? `${name}/f${index}.ts` : `f${index}.ts`));

const mixedLines = (index: number) => 10 + ((index * 7919) % 600);

// по двадцать файлов разных видов в папке
export const synthetic = (count: number) =>
  cityOf(
    Array.from({ length: count }, (_, index) => {
      const extension = index % 11 === 0 ? "test.ts" : index % 17 === 0 ? "md" : "ts";
      return file(`src/m${Math.floor(index / 20)}/f${index}.${extension}`, mixedLines(index));
    }),
  );

export const spread = (count: number, folders: number) =>
  cityOf(
    Array.from({ length: count }, (_, index) =>
      file(`m${index % folders}/f${index}.ts`, mixedLines(index)),
    ),
  );

const extensions = ["png", "test.ts", "md", "kt"];

// папки разной величины и вложенности, особые виды, снесённые, двоичные и повторы пути
export function randomCity(seed: string): City {
  const random = seeded(seed);
  const buildings: CityBuilding[] = [];
  if (random() < 0.7) buildings.push(file("README.md", Math.floor(random() ** 4 * 3000)));
  const folders = 1 + Math.floor(random() ** 2 * 14);
  for (let index = 0; index < folders; index++) {
    const parent = random() < 0.4 ? `g${Math.floor(random() * 3)}/` : "";
    const prefix = index === 0 && random() < 0.5 ? "" : `${parent}d${index}/`;
    const size = 1 + Math.floor(random() ** 2 * 40);
    for (let number = 0; number < size; number++) {
      const extension = extensions[Math.floor(random() * 20)] ?? "ts";
      // повторный номер даёт два здания с одним последним путём
      const twin = random() < 0.03 ? Math.max(0, number - 1) : number;
      const path = `${prefix}f${twin}.${extension}`;
      const lines = Math.floor(random() ** 4 * 3000);
      const fate = random();
      if (fate < 0.1) buildings.push(gone(path, lines));
      else if (fate < 0.12) buildings.push({ paths: [[0, path]], events: [] });
      else buildings.push(file(path, fate < 0.16 ? BINARY : lines));
    }
  }
  return cityOf(buildings);
}
