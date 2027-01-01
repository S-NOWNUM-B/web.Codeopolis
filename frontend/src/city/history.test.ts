// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  BINARY,
  REMOVED,
  UNCOUNTED,
  recordsOf,
  stateAt,
  valueAt,
  type City,
  type CityBuilding,
} from "./history";

const building = (
  events: CityBuilding["events"],
  paths: CityBuilding["paths"] = [[0, "a.ts"]],
): CityBuilding => ({ paths, events });

const city = (...buildings: CityBuilding[]): City => ({ authors: [], steps: [], buildings });

describe("состояние здания на шаге", () => {
  it("до первого события участок пуст", () => {
    expect(stateAt(building([[3, 100]]), 2)).toEqual({ status: "empty" });
  });

  it("после сноса здание снесено", () => {
    const gone = building([
      [0, 100],
      [2, REMOVED],
    ]);
    expect(stateAt(gone, 2)).toEqual({ status: "demolished" });
    expect(stateAt(gone, 7)).toEqual({ status: "demolished" });
  });

  it("после возврата здание снова стоит", () => {
    const back = building([
      [0, 100],
      [2, REMOVED],
      [4, 100],
    ]);
    expect(stateAt(back, 3)).toEqual({ status: "demolished" });
    expect(stateAt(back, 4)).toEqual({ status: "standing", floors: 5, recent: true });
  });

  it("из событий одного шага действует последнее", () => {
    const rewritten = building([
      [0, 100],
      [2, REMOVED],
      [2, 100],
    ]);
    expect(stateAt(rewritten, 2)).toEqual({ status: "standing", floors: 5, recent: true });
  });

  it.each([
    ["двоичный файл", BINARY, 1],
    ["файл без подсчёта строк", UNCOUNTED, 1],
    ["пустой файл", 0, 1],
    ["файл в 100 строк", 100, 5],
    ["файл в 100 000 строк", 100_000, 12],
  ])("%s получает свои этажи", (_, value, floors) => {
    expect(stateAt(building([[0, value]]), 0)).toEqual({
      status: "standing",
      floors,
      recent: true,
    });
  });

  it("недавними считаются шаг события и следующий, но не через один", () => {
    const changed = building([[3, 100]]);
    expect(stateAt(changed, 3)).toMatchObject({ recent: true });
    expect(stateAt(changed, 4)).toMatchObject({ recent: true });
    expect(stateAt(changed, 5)).toMatchObject({ recent: false });
  });
});

describe("значение события на шаге", () => {
  it("`valueAt` берёт последнее событие не позже шага", () => {
    const changed = building([
      [2, 100],
      [4, REMOVED],
      [4, 40],
      [6, BINARY],
    ]);
    expect([1, 2, 3, 4, 5, 9].map((step) => valueAt(changed, step))).toEqual([
      undefined,
      100,
      100,
      40,
      40,
      BINARY,
    ]);
  });
});

describe("записи файлов", () => {
  it("берёт путь после переноса и наибольшее число строк", () => {
    const moved = building(
      [
        [0, 10],
        [1, 300],
        [2, 20],
      ],
      [
        [0, "old/a.ts"],
        [2, "new/a.ts"],
      ],
    );
    expect(recordsOf(city(moved))).toEqual([
      { building: 0, path: "new/a.ts", lines: 300, standing: true },
    ]);
  });

  it("нумерует записи как здания, а снесённое и двоичное не выдаёт за строки", () => {
    const gone = building(
      [
        [0, 40],
        [1, REMOVED],
      ],
      [[0, "gone.ts"]],
    );
    const picture = building([[0, BINARY]], [[0, "logo.png"]]);
    expect(recordsOf(city(gone, picture))).toEqual([
      { building: 0, path: "gone.ts", lines: 40, standing: false },
      { building: 1, path: "logo.png", lines: 0, standing: true },
    ]);
  });

  it("здание без событий и путей не роняет разбор", () => {
    const bare = building([], []);
    expect(recordsOf(city(bare))).toEqual([{ building: 0, path: "", lines: 0, standing: false }]);
    expect(stateAt(bare, 10)).toEqual({ status: "empty" });
  });
});
