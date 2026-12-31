import { useRef, useState } from "react";
import { Block } from "../Block";
import { CityLegend } from "@/components/city/city-legend";
import { CityState, type CityStateKind } from "@/components/city/city-states";
import { CityTooltip } from "@/components/city/city-tooltip";
import type { CityControls } from "@/components/city/scene/actions";
import type { Swipe } from "@/components/city/scene/camera";
import { Controls } from "@/components/city/scene/controls";
import { BINARY, UNCOUNTED } from "@/city/history";
import { CitySketch, type HouseState } from "@/components/city/city-sketch";
import { sampleCity } from "@/components/city/sample-city";

const states: Array<[HouseState, string]> = [
  ["steady", "Файл без изменений"],
  ["recent", "Недавно менялся"],
  ["removed", "Удалён: контур"],
];

const screens: CityStateKind[] = [
  "loading",
  "not-found",
  "busy",
  "network",
  "layout",
  "empty",
  "no-webgl",
];

const districts = Array.from({ length: 27 }, (_, district) => ({
  district,
  name: district === 0 ? "src/main/kotlin/io/github/owner/repository" : `packages/area-${district}`,
  houses: 27 - district,
}));

const tips = [
  { path: "src/app.ts", value: 120 },
  { path: "public/logo.png", value: BINARY },
  {
    path: `${"very-long-folder-name/".repeat(8)}ReallyLongComponentNameForTheTooltip.test.tsx`,
    value: UNCOUNTED,
  },
];

function Panel() {
  const controls = useRef<CityControls>(null);
  const [wheel, setWheel] = useState<Swipe>("pan");
  return (
    <div className="relative min-h-52">
      <Controls controls={controls} wheel={wheel} onWheelChange={setWheel} />
    </div>
  );
}

export function City() {
  return (
    <>
      <Block title="Состояния страницы" note="Показываются вместо города">
        <ul className="grid gap-4 md:grid-cols-2">
          {screens.map((kind) => (
            // экраны рассчитаны на всё окно, в галерее высота окна им не нужна
            <li key={kind} className="rounded-panel border border-line [&>main]:min-h-64">
              <CityState kind={kind} buildHref="/?repo=owner/name" onRetry={() => {}} />
            </li>
          ))}
        </ul>
      </Block>
      <Block title="Легенда" note="Открыта на экране от 1000 на 700">
        <div className="relative h-128">
          <CityLegend districts={districts} />
        </div>
      </Block>
      <Block title="Подсказка по зданию" note="Не выходит за края холста">
        <ul className="grid gap-4 md:grid-cols-3">
          {tips.map(({ path, value }) => (
            <li key={path} className="relative h-28">
              <CityTooltip x={0} y={0} path={path} value={value} kind="house" />
            </li>
          ))}
        </ul>
      </Block>
      <Block title="Пульт камеры">
        <Panel />
      </Block>
      <Block title="Дом" note="Эскиз на SVG; настоящий город будет на three">
        <ul className="grid grid-cols-3 gap-6">
          {states.map(([state, name]) => (
            <li key={state} className="flex flex-col items-center gap-2 text-sm">
              <div className="w-24">
                <CitySketch label={name} houses={[{ column: 0, row: 0, floors: 3, state }]} />
              </div>
              {name}
            </li>
          ))}
        </ul>
      </Block>
      <Block title="Квартал">
        <div className="max-w-xl">
          <CitySketch label="Пример квартала" houses={sampleCity} />
        </div>
      </Block>
    </>
  );
}
