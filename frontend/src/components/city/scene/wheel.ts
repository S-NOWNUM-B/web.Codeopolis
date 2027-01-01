// чем прокрутили: колесо приближает город, а два пальца по тачпаду его двигают

// пауза, после которой прокрутка считается новой
const pauseMs = 400;

// первый щелчок колеса на Mac в Safari: другого признака колеса у этого браузера нет,
// по нему же мышь узнаёт MapLibre
const macNotch = 4.000244140625;

// пикселей в строке и в странице, если браузер считает прокрутку ими
const units = [1, 40, 120];

// один щелчок это от 4 пикселей на Mac до 240 в Firefox на Linux, поэтому шаг держится
// в этих пределах
const [least, most] = [40, 120];

// полный щелчок в 120px даёт x1.35: при x1.85 город проскакивал мимо
const scrollShare = 0.049;
const pinchShare = 0.1;

export interface Scroll {
  zooms: boolean;
  // какая доля расстояния до города остаётся
  share: number;
  // во сколько раз пиксель меньше единицы, в которой пришла прокрутка
  unit: number;
}

function fromMouse(event: WheelEvent, unit: number) {
  if (unit !== 1) return true;
  const { deltaX, deltaY } = event;
  if (deltaX !== 0 || deltaY === 0) return false;
  if (deltaY % macNotch === 0) return true;
  // в типах этого поля нет, но его отдают все браузеры
  const { wheelDeltaY: ticks = 0 } = event as WheelEvent & { wheelDeltaY?: number };
  // Chrome делит щелчок на масштаб страницы, а внешний размер окна от него не зависит.
  // Панель сбоку или снизу меняет одно отношение, масштаб меняет оба
  const zoom = Math.min(
    window.outerWidth / window.innerWidth,
    window.outerHeight / window.innerHeight,
  );
  // у тачпада на Mac оно втрое больше пикселей, а у прочих первое касание меньше щелчка
  return Math.abs(ticks + deltaY * 3) > 1 && Math.abs(ticks) * zoom >= 60;
}

function powerOf(event: WheelEvent, unit: number) {
  const size = Math.abs(event.deltaY) * unit;
  // щипок всегда в пикселях. Предел нужен колесу с Ctrl: в Chrome оно неотличимо от щипка
  if (event.ctrlKey && unit === 1) return Math.min(size * pinchShare, most * scrollShare);
  // строки бывают дробными: точное колесо делит щелчок на части, и поднимать их нельзя
  const step = unit === 1 && size ? Math.max(size, least) : size;
  return Math.min(step, most) * scrollShare;
}

export function createScrolls() {
  let last = -Infinity;
  let mouse = false;
  return (event: WheelEvent): Scroll => {
    // до deltaY: иначе Firefox переведёт строки в пиксели, и колесо станет похоже на тачпад
    const unit = units[event.deltaMode] ?? 1;
    // щипок приходит с ctrlKey, и об устройстве по нему судить нельзя
    if (!event.ctrlKey) {
      // к середине быстрого жеста числа тачпада и колеса похожи, решает начало
      if (event.timeStamp - last > pauseMs) mouse = fromMouse(event, unit);
      last = event.timeStamp;
    }
    return {
      // колесо вбок и колесо с Shift на Mac двигают город: приближать им нечем
      zooms: mouse && event.deltaY !== 0,
      share: 0.95 ** (-Math.sign(event.deltaY) * powerOf(event, unit)),
      unit,
    };
  };
}
