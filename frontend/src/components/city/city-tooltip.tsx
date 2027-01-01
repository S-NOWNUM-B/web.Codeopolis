// Своё, потому что: подсказка кита привязана к элементу, а дом на холсте это точка под курсором
import { useLayoutEffect, useRef } from "react";
import { BINARY, UNCOUNTED } from "@/city/history";
import type { Kind } from "@/city/kinds";
import { kindTitles } from "./city-legend";

const gap = 14;
const margin = 8;

interface Props {
  // место курсора внутри родителя
  x: number;
  y: number;
  path: string;
  // последнее значение файла: число строк или признак
  value: number;
  kind: Kind;
}

function linesOf(value: number) {
  if (value === BINARY) return "двоичный файл";
  if (value === UNCOUNTED) return "строки не подсчитаны";
  return `строк: ${value}`;
}

export function CityTooltip({ x, y, path, value, kind }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const cut = path.lastIndexOf("/") + 1;

  // размер подсказки зависит от пути, поэтому место считается по уже отрисованной
  useLayoutEffect(() => {
    const tip = box.current;
    const area = tip?.parentElement;
    if (!tip || !area) return;
    const left = Math.min(x + gap, area.clientWidth - tip.offsetWidth - margin);
    // у нижнего края подсказка встаёт над курсором, чтобы не закрывать дом
    const below = y + gap + tip.offsetHeight + margin <= area.clientHeight;
    const top = below ? y + gap : y - gap - tip.offsetHeight;
    tip.style.left = `${Math.max(margin, left)}px`;
    tip.style.top = `${Math.max(margin, top)}px`;
  });

  return (
    <div
      ref={box}
      role="tooltip"
      // w-max: иначе у правого края ширина ужималась бы ещё до измерения
      className="pointer-events-none absolute z-20 w-max max-w-72 rounded-control border-2 border-edge bg-card px-3 py-2 text-xs text-ink shadow-raised"
    >
      <p className="font-semibold">
        {/* длинный путь режется по папкам, а имя файла остаётся целым */}
        {cut > 0 && <span className="block truncate text-muted">{path.slice(0, cut)}</span>}
        <span className="block break-all">{path.slice(cut)}</span>
      </p>
      <p className="text-muted">
        {linesOf(value)}, {kindTitles[kind]}
      </p>
    </div>
  );
}
