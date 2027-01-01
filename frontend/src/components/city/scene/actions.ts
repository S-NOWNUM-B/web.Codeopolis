export type Action =
  | "forward"
  | "back"
  | "left"
  | "right"
  | "turnLeft"
  | "turnRight"
  | "tiltUp"
  | "tiltDown"
  | "zoomIn"
  | "zoomOut";

// то, чем панель кнопок управляет камерой внутри сцены
export interface CityControls {
  hold: (action: Action) => void;
  release: (action: Action) => void;
  reset: () => void;
  // сразу, без разгона: для замера
  look: (distance: number, azimuth: number) => void;
}

// сколько секунд движения стоит одно короткое нажатие
export const tap = 0.12;

// что сейчас удерживается кнопками и клавишами и сколько каждое уже проехало
export function createHolds() {
  const held = new Map<string, { action: Action; seconds: number }>();
  return {
    press(source: string, action: Action) {
      // автоповтор клавиши не начинает удержание заново, а смена действия хранит его время:
      // иначе отпускание добирало бы новое действие до целого шага
      held.set(source, { action, seconds: held.get(source)?.seconds ?? 0 });
    },
    sources: () => [...held.keys()],
    // возвращает недобранное до одного шага
    release(source: string) {
      const hold = held.get(source);
      held.delete(source);
      return hold && hold.seconds < tap
        ? { action: hold.action, seconds: tap - hold.seconds }
        : null;
    },
    advance(seconds: number) {
      return [...held.values()].map((hold) => {
        hold.seconds += seconds;
        return hold.action;
      });
    },
    clear: () => held.clear(),
  };
}
