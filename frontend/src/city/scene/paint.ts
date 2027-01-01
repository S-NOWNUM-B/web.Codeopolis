// роли экземпляров превращаются в цвет на главном потоке: смена темы не трогает расчёт воркера
import { Color, MathUtils } from "three";
import { roles, type Role } from "./sink";

type Painted = Exclude<Role, "wall" | "roof">;

// газон красится как парк, своего токена у него нет
const tokens: Record<Painted, string> = {
  stone: "stone",
  dome: "dome",
  glass: "glass",
  lit: "lit",
  trim: "trim",
  field: "field",
  trunk: "trunk",
  leaf1: "leaf-1",
  leaf2: "leaf-2",
  leaf3: "leaf-3",
  leaf4: "leaf-4",
  road: "road",
  lane: "lane",
  base: "base",
  block: "block",
  park: "park",
  lawn: "park",
};

export interface Tones {
  // block ещё без цвета района
  roles: Record<Painted, Color>;
  districts: Color[];
  tint: number;
  sky: Color;
  earth: Color;
  ambient: number;
  sun: number;
  sunColor: Color;
  label: string;
  labelEdge: string;
  labelText: string;
}

export function readTones(style: CSSStyleDeclaration): Tones {
  // сборка сокращает значения, а вокруг них бывают пробелы
  const text = (name: string) => style.getPropertyValue(`--cp-city-${name}`).trim();
  const color = (name: string) => new Color().setStyle(text(name));
  return {
    roles: Object.fromEntries(
      Object.entries(tokens).map(([role, name]) => [role, color(name)]),
    ) as Record<Painted, Color>,
    districts: Array.from({ length: 12 }, (_, index) => color(`district-${index + 1}`)),
    tint: Number(text("tint")),
    sky: color("sky"),
    earth: color("earth"),
    ambient: Number(text("ambient")),
    sun: Number(text("sun")),
    sunColor: color("sun-color"),
    label: text("label"),
    labelEdge: text("label-edge"),
    labelText: text("label-text"),
  };
}

const { lerp } = MathUtils;

export function paintColor(paint: Uint8Array, index: number, tones: Tones, into: Color): Color {
  const at = index * 4;
  const role = roles[paint[at] ?? 0] ?? "stone";
  // без района в массиве 255, и такого цвета нет
  const district = tones.districts[paint[at + 1] ?? 255];
  const a = (paint[at + 2] ?? 0) / 255;
  const b = (paint[at + 3] ?? 0) / 255;

  if (role === "wall")
    return into
      .copy(district ?? tones.roles.stone)
      .offsetHSL(lerp(-0.015, 0.015, a), 0, lerp(-0.07, 0.09, b));
  if (role === "roof")
    return into.copy(district ?? tones.roles.stone).offsetHSL(lerp(-0.04, 0.02, a), -0.12, -0.2);
  into.copy(tones.roles[role]);
  if (role === "block" && district) into.lerp(district, tones.tint);
  return into;
}
