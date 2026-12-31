// Своё, потому что: в ките нет сворачиваемой легенды
import { useState } from "react";
import type { Kind } from "@/city/kinds";

const kinds: Array<[kind: Kind, title: string, hint: string]> = [
  ["capitol", "Капитолий", "README и точки входа: купол и колонны"],
  [
    "stadium",
    "Стадион",
    "тесты: чаша с мачтами, остальные площадки с трибуной и залы с круглой крышей",
  ],
  ["library", "Библиотека", "документы: колонны и треугольный фронтон"],
  ["mall", "Торговый центр", "картинки и статика: полосатые навесы, лавки"],
  ["house", "Дома и башни", "остальной код: крыша по имени, этажи по строкам"],
];

export const kindTitles = Object.fromEntries(kinds.map(([kind, title]) => [kind, title])) as Record<
  Kind,
  string
>;

const shown = 24;

export interface LegendDistrict {
  // номер района задаёт его цвет на карте
  district: number;
  name: string;
  houses: number;
}

// районы приходят от крупных к мелким
export function CityLegend({ districts }: { districts: LegendDistrict[] }) {
  // раскрытием дальше управляет человек: смена размера окна его не трогает
  const [open] = useState(() => window.innerWidth >= 1000 && window.innerHeight >= 700);
  const rest = districts.length - shown;

  return (
    <details
      open={open}
      className="absolute top-2 left-2 z-10 max-h-11/12 max-w-64 overflow-y-auto rounded-panel border-2 border-edge bg-card text-xs text-ink shadow-raised"
    >
      {/* отступ здесь, чтобы нажималась вся плашка, а закреплена она, чтобы закрыть длинный список */}
      <summary className="sticky top-0 cursor-pointer rounded-panel bg-card p-3 text-sm font-semibold outline-brand focus-visible:outline-2 focus-visible:-outline-offset-2">
        Легенда
      </summary>
      <div className="px-3 pb-3">
        <ul className="flex flex-col gap-1.5">
          {kinds.map(([kind, title, hint]) => (
            <li key={kind}>
              <span className="font-semibold">{title}</span>
              <span className="text-muted">: {hint}</span>
            </li>
          ))}
          <li className="text-muted">Ярко освещено: файл менялся в последних коммитах</li>
        </ul>
        <p className="mt-3 text-sm font-semibold">Районы</p>
        <ul aria-label="Районы" className="mt-1.5 flex flex-col gap-1">
          {districts.slice(0, shown).map(({ district, name, houses }) => (
            <li key={district} className="flex items-center gap-2">
              <span
                aria-hidden
                className="size-3 shrink-0 rounded-sm"
                // цветов двенадцать, дальше они идут по кругу, как на карте
                style={{ background: `var(--cp-city-district-${(district % 12) + 1})` }}
              />
              <span className="min-w-0 break-all">{name}</span>
              <span className="ml-auto text-muted">{houses}</span>
            </li>
          ))}
        </ul>
        {rest > 0 && <p className="mt-1.5 text-muted">и ещё {rest}</p>}
      </div>
    </details>
  );
}
