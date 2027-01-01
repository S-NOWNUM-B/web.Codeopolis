// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { districtsOf } from "./districts";
import { footprintsOf } from "./footprints";
import type { FileRecord } from "./history";

type File = [path: string, lines?: number, standing?: boolean];

const footprints = (...files: File[]) => {
  const records = files.map(([path, lines = 10, standing = true], building): FileRecord => ({
    building,
    path,
    lines,
    standing,
  }));
  return footprintsOf(records, districtsOf(records));
};

const majors = (...files: File[]) =>
  footprints(...files)
    .filter(({ major }) => major)
    .map(({ building }) => building);

const many = (folder: string, count: number): File[] =>
  Array.from({ length: count }, (_, index) => [`${folder}/f${index}.ts`]);

describe("крупные здания", () => {
  it("делает крупным капитолием только корневой README.md", () => {
    const [readme, main, nested] = footprints(["README.md"], ["src/main.ts"], ["app/README.md"]);

    expect(readme).toMatchObject({ kind: "capitol", major: true, side: 6.4 });
    expect(main).toMatchObject({ kind: "capitol", major: false });
    expect(nested).toMatchObject({ kind: "capitol", major: false });
  });

  it.each([
    ["торгового центра", "png"],
    ["стадиона", "test.ts"],
    ["библиотеки", "md"],
  ])("берёт для %s в районе один файл с наибольшим числом строк", (_, extension) => {
    expect(
      majors([`a.${extension}`, 5], [`b.${extension}`, 50], [`c.${extension}`, 20], ["d.ts", 900]),
    ).toEqual([1]);
  });

  it("при равенстве строк берёт первый по пути", () => {
    expect(majors(["b.png", 0], ["a.png", 0], ["c.png", 0])).toEqual([1]);
  });

  it("выбирает крупные здания отдельно в каждом районе", () => {
    expect(majors(["one/a.md"], ...many("one", 5), ["two/b.md"], ...many("two", 5))).toEqual([
      0, 6,
    ]);
  });

  it("из зданий с одним путём берёт стоящее, даже если снесённое больше", () => {
    expect(majors(["a.md", 20, true], ["a.md", 500, false])).toEqual([0]);
    expect(majors(["a.md", 500, false], ["a.md", 20, true])).toEqual([1]);
  });

  it("из снесённых зданий с одним путём берёт здание с большим номером", () => {
    expect(majors(["a.md", 500, false], ["a.md", 20, false])).toEqual([1]);
    expect(majors(["README.md", 5, false], ["README.md", 5, false])).toEqual([1]);
  });

  it("оставляет снесённый файл без соперников крупным", () => {
    expect(majors(["docs.md", 20, false], ["a.ts"])).toEqual([0]);
  });
});

describe("участки", () => {
  it("идут по номерам зданий и знают свой район", () => {
    const list = footprints(...many("b", 5), ...many("a", 5));

    expect(list.map(({ building }) => building)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(list.map(({ district }) => district)).toEqual([1, 1, 1, 1, 1, 0, 0, 0, 0, 0]);
    expect(list[0]).toMatchObject({ path: "b/f0.ts", kind: "house", major: false });
  });

  it("растит сторону малого здания с числом строк до предела 3,8", () => {
    const [empty, hundred, huge] = footprints(["a.ts", 0], ["b.ts", 100], ["c.ts", 100_000]);

    expect(empty?.side).toBeCloseTo(1.61);
    expect(hundred?.side).toBeCloseTo(2.6);
    expect(huge?.side).toBe(3.8);
  });

  it("даёт крупному зданию сторону 4,8, а малому особому обычную", () => {
    const [big, small] = footprints(["a.md", 100], ["b.md", 100]);

    expect(big?.side).toBe(4.8);
    expect(small?.side).toBeCloseTo(2.6);
  });
});
