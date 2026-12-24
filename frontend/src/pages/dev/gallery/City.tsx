import { Block } from "../Block";
import { CitySketch, type HouseState } from "@/components/city/city-sketch";
import { sampleCity } from "@/components/city/sample-city";

const states: Array<[HouseState, string]> = [
  ["steady", "Файл без изменений"],
  ["recent", "Недавно менялся"],
  ["removed", "Удалён: контур"],
];

export function City() {
  return (
    <>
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
