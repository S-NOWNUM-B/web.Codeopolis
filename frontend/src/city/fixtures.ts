// искусственные города и история этого репозитория: только для тестов
import { BINARY, REMOVED, type City, type CityBuilding } from "./history";
import { seeded } from "./layout/random";
import repo from "./repo.fixture.json";
import { readTones } from "./scene/paint";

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

// двадцать файлов папки со всеми пятью видами зданий
const measureNames = [
  "README.md",
  "main.ts",
  "a.test.ts",
  "notes.md",
  "assets/a.png",
  ...Array.from({ length: 15 }, (_, index) => `f${index}.ts`),
];
const measureSteps = 10;

// город для замера: gone это снесённые сверх стоящих
export function measureCity(standing: number, gone = 0): City {
  const random = seeded("measure", `${standing}`, `${gone}`);
  const buildings = Array.from({ length: standing + gone }, (_, index): CityBuilding => {
    const path = `m${Math.floor(index / 20)}/${measureNames[index % 20]}`;
    const lines = () => Math.floor(random() ** 2 * 1500);
    const events: CityBuilding["events"] = [[0, lines()]];
    if (index >= standing) events.push([measureSteps / 2, REMOVED]);
    else if (random() < 0.1) events.push([measureSteps - 1, lines()]);
    return { paths: [[0, path]], events };
  });
  const steps = Array.from({ length: measureSteps }, (_, step): City["steps"][number] => [
    step,
    [],
    false,
  ]);
  return { authors: [], steps, buildings };
}

// все краски одного цвета: по нему видно, какой темой покрашено
export const flatTones = (color: string) =>
  readTones({
    getPropertyValue: (name: string) => (/-(tint|ambient|sun)$/.test(name) ? "0" : color),
  } as CSSStyleDeclaration);
