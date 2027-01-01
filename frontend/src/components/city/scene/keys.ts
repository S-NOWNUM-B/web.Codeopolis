import type { Action } from "./actions";

type Command = Action | "reset";

// коды клавиш, а не буквы: в русской раскладке управление то же
const keys: Record<string, Action> = {
  KeyW: "forward",
  ArrowUp: "forward",
  KeyS: "back",
  ArrowDown: "back",
  KeyA: "left",
  ArrowLeft: "left",
  KeyD: "right",
  ArrowRight: "right",
};

// как в картах: с Shift стрелки поворачивают и наклоняют
const turns: Record<string, Action> = {
  ArrowLeft: "turnLeft",
  ArrowRight: "turnRight",
  ArrowUp: "tiltUp",
  ArrowDown: "tiltDown",
};

// а здесь символы: в разных раскладках они на разных клавишах. Плюс печатают и без Shift
const symbols: Record<string, Command> = {
  "+": "zoomIn",
  "=": "zoomIn",
  "-": "zoomOut",
  "0": "reset",
};

// в поле ввода эти клавиши двигают курсор и печатают, а не водят камеру
const fields = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

// что делает стрелка: зажатая меняет действие вместе с Shift
export function arrowOf(code: string, shiftKey: boolean): Action | null {
  if (!(code in turns)) return null;
  return (shiftKey ? turns[code] : keys[code]) ?? null;
}

// длинная легенда прокручивается стрелками, пока фокус в ней
function scrollsList(target: Element) {
  const list = target.closest("details");
  return list !== null && list.scrollHeight > list.clientHeight;
}

export function commandOfKey({ target, code, key, shiftKey }: KeyboardEvent): Command | null {
  if (target instanceof Element && target.closest(fields)) return null;
  const arrow = arrowOf(code, shiftKey);
  if (arrow) return target instanceof Element && scrollsList(target) ? null : arrow;
  // минус с Shift; без Shift этот символ на французской раскладке печатает восьмёрка
  const symbol = shiftKey && key === "_" ? "-" : key;
  const command = keys[code] ?? symbols[symbol];
  if (command) return command;
  // на французской раскладке ноль без Shift печатает букву
  return !shiftKey && (code === "Digit0" || code === "Numpad0") ? "reset" : null;
}
