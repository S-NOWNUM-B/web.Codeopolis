// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { kindOf } from "./kinds";

describe("вид файла по пути", () => {
  it.each([
    ["README.md", "capitol"],
    ["src/main.ts", "capitol"],
    ["public/index.html", "capitol"],
    ["api/CodeopolisApplication.kt", "capitol"],
    ["api/Application.kt", "capitol"],
    ["Application.kt", "capitol"],
    ["src/main.test.ts", "stadium"],
    ["docs/branding/mark.SVG", "mall"],
    ["LICENSE", "library"],
    ["docs/design.md", "library"],
    ["src/utils/cx.ts", "house"],
  ])("%s это %s", (path, kind) => {
    expect(kindOf(path)).toBe(kind);
  });
});
