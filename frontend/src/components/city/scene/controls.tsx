// Своё, потому что: в ките нет пульта камеры, поэтому кнопки кита расставлены крестом и столбцами
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDownDouble,
  ChevronUpDouble,
  Minus,
  Plus,
  RefreshCcw01,
  ReverseLeft,
  ReverseRight,
} from "@untitledui/icons";
import type { FC, RefObject } from "react";
import { Button } from "@/components/base/buttons/button";
import { cx } from "@/utils/cx";
import type { Action, CityControls } from "./actions";

type Item = [action: Action, name: string, icon: FC<{ className?: string }>];

// места в кресте повторяют стрелки клавиатуры
const arrows: Array<[...Item, place: string]> = [
  ["forward", "Вперёд", ArrowUp, "col-start-2 row-start-1"],
  ["left", "Влево", ArrowLeft, "col-start-1 row-start-2"],
  ["right", "Вправо", ArrowRight, "col-start-3 row-start-2"],
  ["back", "Назад", ArrowDown, "col-start-2 row-start-3"],
];

const orbit: Item[] = [
  ["turnLeft", "Повернуть влево", ReverseLeft],
  ["turnRight", "Повернуть вправо", ReverseRight],
  ["tiltUp", "Наклонить вверх", ChevronUpDouble],
  ["tiltDown", "Наклонить вниз", ChevronDownDouble],
];

const scale: Item[] = [
  ["zoomIn", "Ближе", Plus],
  ["zoomOut", "Дальше", Minus],
];

interface Props {
  controls: RefObject<CityControls | null>;
}

export function Controls({ controls }: Props) {
  const key = ([action, label, icon]: Item, place?: string) => (
    <Button
      key={action}
      color="secondary"
      aria-label={label}
      iconLeading={icon}
      // долгое нажатие пальцем не должно выделять страницу
      className={cx("touch-none select-none", place)}
      onPressStart={() => controls.current?.hold(action)}
      onPressEnd={() => controls.current?.release(action)}
    />
  );
  const group = (name: string, items: Item[]) => (
    <div role="group" aria-label={name} className="grid grid-cols-2 gap-1">
      {items.map((item) => key(item))}
    </div>
  );

  return (
    <div className="flex shrink-0 justify-center gap-3 p-2 md:absolute md:right-0 md:bottom-0 md:z-10">
      <div role="group" aria-label="Перемещение" className="grid grid-cols-3 gap-1">
        {arrows.map(([action, label, icon, place]) => key([action, label, icon], place))}
        <div role="group" aria-label="Вид" className="col-start-2 row-start-2 flex">
          <Button
            color="secondary"
            aria-label="Вернуть исходный вид"
            iconLeading={RefreshCcw01}
            onPress={() => controls.current?.reset()}
          />
        </div>
      </div>
      <div className="flex flex-col gap-1">
        {group("Поворот и наклон", orbit)}
        {group("Масштаб", scale)}
      </div>
    </div>
  );
}
