import type { Action } from "./actions";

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

// в поле ввода эти клавиши двигают курсор и печатают, а не водят камеру
const fields = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

export function actionOfKey(event: KeyboardEvent): Action | null {
  if (event.target instanceof Element && event.target.closest(fields)) return null;
  return keys[event.code] ?? null;
}
