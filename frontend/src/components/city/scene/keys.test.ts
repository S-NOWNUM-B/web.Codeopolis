import { describe, expect, it } from "vite-plus/test";
import { actionOfKey } from "./keys";

// событие, каким его видит обработчик окна: с заполненной целью
function press(code: string, html = "<div></div>") {
  document.body.innerHTML = html;
  const target = document.body.querySelector("[data-target]") ?? document.body;
  let action: ReturnType<typeof actionOfKey> | undefined;
  window.addEventListener("keydown", (event) => (action = actionOfKey(event)), { once: true });
  target.dispatchEvent(new KeyboardEvent("keydown", { code, bubbles: true }));
  return action;
}

describe("клавиши камеры", () => {
  it.each([
    ["KeyW", "forward"],
    ["ArrowDown", "back"],
    ["KeyA", "left"],
    ["ArrowRight", "right"],
  ])("%s ведёт камеру", (code, action) => {
    expect(press(code)).toBe(action);
  });

  it("чужая клавиша ничего не делает", () => {
    expect(press("KeyQ")).toBeNull();
  });

  it.each([
    "<input data-target />",
    "<textarea data-target></textarea>",
    "<select data-target></select>",
    '<div contenteditable="true"><span data-target></span></div>',
    '<div contenteditable=""><span data-target></span></div>',
  ])("клавиши не перехватываются в поле ввода %s", (html) => {
    expect(press("ArrowUp", html)).toBeNull();
  });

  it("выключенное редактирование не поле ввода", () => {
    expect(press("KeyW", '<div contenteditable="false" data-target></div>')).toBe("forward");
  });
});
