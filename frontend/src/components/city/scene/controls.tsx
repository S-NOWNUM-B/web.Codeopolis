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
import { type FC, type RefObject, useState } from "react";
import { Button } from "@/components/base/buttons/button";
import { cx } from "@/utils/cx";
import type { Action, CityControls } from "./actions";
import type { Swipe } from "./camera";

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

const storageKey = "cp-wheel";

// хранилище бывает закрыто настройками браузера, и тогда уже само обращение к нему бросает
function storedWheel(): Swipe {
  try {
    return localStorage.getItem(storageKey) === "zoom" ? "zoom" : "pan";
  } catch {
    return "pan";
  }
}

export function useWheelMode(): [Swipe, (next: Swipe) => void] {
  const [wheel, setWheel] = useState(storedWheel);
  const change = (next: Swipe) => {
    setWheel(next);
    try {
      localStorage.setItem(storageKey, next);
    } catch {
      // без хранилища выбор действует до перезагрузки
    }
  };
  return [wheel, change];
}

interface Props {
  controls: RefObject<CityControls | null>;
  wheel: Swipe;
  onWheelChange: (next: Swipe) => void;
}

export function Controls({ controls, wheel, onWheelChange }: Props) {
  const zooms = wheel === "zoom";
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
    <div className="flex shrink-0 flex-col items-center gap-2 p-2 md:absolute md:right-0 md:bottom-0 md:z-10 md:items-end">
      <Button
        color={zooms ? "primary" : "secondary"}
        aria-pressed={zooms}
        onPress={() => onWheelChange(zooms ? "pan" : "zoom")}
      >
        Колесо приближает
      </Button>
      <div className="flex gap-3">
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
    </div>
  );
}
