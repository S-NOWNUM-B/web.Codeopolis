// @vitest-environment node
import { readFileSync } from "node:fs";
import { Color } from "three";
import { describe, expect, it } from "vite-plus/test";
import { paintColor, readTones } from "./paint";
import { roles, type Role } from "./sink";

const sheet = readFileSync(new URL("../../styles/tokens.css", import.meta.url), "utf8");

// объявления одного блока tokens.css: getComputedStyle в Node не на чем вызвать
const declared = (selector: string) =>
  new Map(
    [
      ...(sheet.split(`\n${selector} {`)[1]?.split("\n}")[0] ?? "").matchAll(
        /(--cp-city-[\w-]+):([^;]+);/g,
      ),
    ].map(([, name = "", value = ""]) => [name, value]),
  );

const styleOf = (values: Map<string, string>) =>
  ({ getPropertyValue: (name: string) => values.get(name) ?? "" }) as CSSStyleDeclaration;

const light = declared(":root");
const tones = readTones(styleOf(light));

const painted = (role: Role, district: number, a = 0, b = 0) =>
  paintColor(
    new Uint8Array([9, 9, 9, 9, roles.indexOf(role), district, a, b]),
    1,
    tones,
    new Color(),
  );

const lerp = (from: number, to: number, t: number) => from + (to - from) * t;

describe("краски города", () => {
  it("читает все токены обеих тем", () => {
    for (const values of [light, new Map([...light, ...declared(".dark-mode")])]) {
      const read = readTones(styleOf(values));
      expect(Object.keys(read.roles).sort()).toEqual(
        roles.filter((role) => role !== "wall" && role !== "roof").sort(),
      );
      expect(read.districts).toHaveLength(12);
      expect(read.roles.leaf4).toEqual(new Color(values.get("--cp-city-leaf-4")?.trim()));
      expect(read.tint).toBe(Number(values.get("--cp-city-tint")));
      expect(read.ambient).toBeGreaterThan(1);
      expect(read.label).toBe(values.get("--cp-city-label")?.trim());
    }
  });

  it("у каждого прочитанного токена есть значение", () => {
    // без значения three молча оставил бы белый цвет
    const missing: string[] = [];
    readTones({
      getPropertyValue: (name: string) => {
        const value = light.get(name)?.trim() ?? "";
        if (!value) missing.push(name);
        return value;
      },
    } as CSSStyleDeclaration);
    expect(missing).toEqual([]);
  });

  it("разбирает значения после сжатия сборкой и с пробелами по краям", () => {
    const squeezed = new Map([
      ...light,
      ["--cp-city-tint", " .2 "],
      ["--cp-city-label", " #fff "],
      ["--cp-city-sky", " #fff "],
      ["--cp-city-base", "tan"],
    ]);
    const read = readTones(styleOf(squeezed));

    expect(read.tint).toBe(0.2);
    expect(read.label).toBe("#fff");
    expect(read.sky).toEqual(new Color("#ffffff"));
    expect(read.roles.base).toEqual(new Color("#d2b48c"));
  });

  it("краска стены и квартала это цвет района с небольшим разбросом", () => {
    const district = () => new Color(light.get("--cp-city-district-3")?.trim());
    const [a, b] = [204 / 255, 51 / 255];

    expect(painted("wall", 2, 204, 51)).toEqual(
      district().offsetHSL(lerp(-0.015, 0.015, a), 0, lerp(-0.07, 0.09, b)),
    );
    expect(painted("roof", 2, 204, 51)).toEqual(
      district().offsetHSL(lerp(-0.04, 0.02, a), -0.12, -0.2),
    );
    expect(painted("block", 2)).toEqual(
      new Color(light.get("--cp-city-block")?.trim()).lerp(district(), 0.2),
    );
    expect(painted("block", 255)).toEqual(tones.roles.block);
    expect(painted("lawn", 2)).toEqual(new Color(light.get("--cp-city-park")?.trim()));
    expect(painted("stone", 2)).toEqual(tones.roles.stone);
  });
});
