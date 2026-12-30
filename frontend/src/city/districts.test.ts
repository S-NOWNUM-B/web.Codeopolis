// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { districtsOf } from "./districts";
import { recordsOf, type City, type FileRecord } from "./history";
import repo from "./repo.fixture.json";

const records = (...paths: string[]): FileRecord[] =>
  paths.map((path, building) => ({ building, path, lines: 10, standing: true }));

const many = (folder: string, count: number) =>
  Array.from({ length: count }, (_, index) => `${folder}/f${index}.ts`);

const labels = (...paths: string[]) => districtsOf(records(...paths)).map(({ label }) => label);

// по двадцать файлов разных видов в папке
const synthetic = (count: number) =>
  records(
    ...Array.from({ length: count }, (_, index) => {
      const extension = index % 11 === 0 ? "test.ts" : index % 17 === 0 ? "md" : "ts";
      return `src/m${Math.floor(index / 20)}/f${index}.${extension}`;
    }),
  );

describe("районы и их подписи", () => {
  it("называет корень «Центр», а остаток папки именем самой папки", () => {
    expect(labels("a.ts", "b.ts")).toEqual(["Центр"]);
    expect(labels("a.ts", "tiny/b.ts", ...many("big", 6))).toEqual(["big", "Центр"]);
    // большая папка делится, её собственные файлы остаются под её именем
    expect(labels(...many("src/app", 20), ...many("src/pages", 20), "src/main.ts")).toEqual([
      "src/app",
      "src/pages",
      "src",
    ]);
  });

  it("даёт корневому району пустой полный путь", () => {
    expect(districtsOf(records("a.ts"))).toEqual([{ path: "", label: "Центр", members: [0] }]);
  });

  it("без записей не создаёт районов", () => {
    expect(districtsOf([])).toEqual([]);
  });

  it.each([
    ["репозиторий", recordsOf(repo as unknown as City)],
    ["600 файлов", synthetic(600)],
  ])("не показывает служебных слов и не повторяет подписи: %s", (_, list) => {
    const districts = districtsOf(list);
    expect(districts.filter(({ label }) => /прочее|мелочь/.test(label))).toEqual([]);
    expect(new Set(districts.map(({ label }) => label)).size).toBe(districts.length);
    expect(districts.flatMap(({ members }) => members).sort((a, b) => a - b)).toEqual(
      list.map((_record, index) => index),
    );
  });

  it("проходит цепочку единственной папки и берёт с собой мелкие файлы верхних уровней", () => {
    const districts = districtsOf(records("README.md", "src/a.ts", ...many("src/main/app", 10)));

    expect(districts).toHaveLength(1);
    expect(districts[0]).toMatchObject({ path: "src/main/app" });
    expect(districts[0]?.members).toHaveLength(12);
  });

  it("не проходит уровень, где своих файлов хватает на район", () => {
    expect(labels("a.ts", "b.ts", "c.ts", "d.ts", "e.ts", ...many("src", 6))).toEqual([
      "src",
      "Центр",
    ]);
  });

  it("не делит большую папку без вложенных", () => {
    expect(labels(...many("huge", 40), ...many("other", 6))).toEqual(["huge", "other"]);
  });

  it("не строит дерево районов глубже 32 папок", () => {
    const forked = (above: number) => {
      const trunk = "d/".repeat(above);
      return [...many(`${trunk}a`, 20), ...many(`${trunk}b`, 20)];
    };

    // развилка на 32-й папке ещё делит район, на 33-й уже нет
    expect(labels(...forked(31))).toHaveLength(2);
    expect(districtsOf(records(...forked(32))).map(({ path }) => path)).toEqual([
      "d/".repeat(32).slice(0, -1),
    ]);
  });

  it("оставляет снесённый файл в районе", () => {
    const list = records(...many("docs", 6), ...many("src", 6));
    const gone = list.map((record) => ({ ...record, standing: false }));

    expect(districtsOf(gone)).toEqual(districtsOf(list));
    expect(districtsOf(gone).flatMap(({ members }) => members)).toHaveLength(12);
  });

  it("сокращает длинный путь до первой и двух последних папок", () => {
    expect(labels(...many("src/main/kotlin/a/api", 6))).toEqual(["src/…/a/api"]);
    expect(labels(...many("a/b/c", 6))).toEqual(["a/b/c"]);
  });

  it("показывает целиком пути, которые после сокращения совпали", () => {
    expect(
      labels(...many("src/main/kotlin/a/api", 30), ...many("src/test/kotlin/a/api", 30)),
    ).toEqual(["src/main/kotlin/a/api", "src/test/kotlin/a/api"]);
  });

  it("отличает подписью папку «Центр» от остатка корня", () => {
    const districts = districtsOf(records("a.ts", ...many("Центр", 6), ...many("src", 6)));

    expect(districts.map(({ path, label }) => [path, label])).toEqual([
      ["src", "src"],
      ["Центр", "Центр/"],
      ["", "Центр"],
    ]);
  });

  it("упорядочивает папки и файлы по кодам символов", () => {
    expect(labels(...many("b", 6), ...many("B", 6))).toEqual(["B", "b"]);
    expect(districtsOf(records("b.ts", "a.ts", "B.ts", "a.ts"))[0]?.members).toEqual([2, 1, 3, 0]);
  });

  it("берёт пути с пробелами и не латиницей как есть", () => {
    expect(labels(...many("мои заметки", 6), ...many("src dir", 6))).toEqual([
      "src dir",
      "мои заметки",
    ]);
  });

  it("группирует 50 000 файлов в одной папке быстрее секунды", () => {
    const list = records(...many("src", 50_000));
    const started = performance.now();
    const districts = districtsOf(list);

    expect(performance.now() - started).toBeLessThan(1000);
    expect(districts.map(({ members }) => members.length)).toEqual([50_000]);
  });
});
