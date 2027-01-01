import { describe, expect, it, vi } from "vite-plus/test";
import { arrowOf, commandOfKey } from "./keys";

// событие, каким его видит обработчик окна: с заполненной целью
function press(init: KeyboardEventInit, html = "<div></div>") {
  document.body.innerHTML = html;
  const target = document.body.querySelector("[data-target]") ?? document.body;
  let command: ReturnType<typeof commandOfKey> | undefined;
  window.addEventListener("keydown", (event) => (command = commandOfKey(event)), { once: true });
  target.dispatchEvent(new KeyboardEvent("keydown", { ...init, bubbles: true }));
  return command;
}

describe("клавиши камеры", () => {
  it.each<[string, KeyboardEventInit, string]>([
    ["W", { code: "KeyW" }, "forward"],
    ["вниз", { code: "ArrowDown" }, "back"],
    ["A", { code: "KeyA" }, "left"],
    ["вправо", { code: "ArrowRight" }, "right"],
    ["Shift и W", { code: "KeyW", shiftKey: true }, "forward"],
    ["Shift и влево", { code: "ArrowLeft", shiftKey: true }, "turnLeft"],
    ["Shift и вправо", { code: "ArrowRight", shiftKey: true }, "turnRight"],
    ["Shift и вверх", { code: "ArrowUp", shiftKey: true }, "tiltUp"],
    ["Shift и вниз", { code: "ArrowDown", shiftKey: true }, "tiltDown"],
    ["плюс без Shift", { code: "Equal", key: "=" }, "zoomIn"],
    ["плюс", { code: "Equal", key: "+", shiftKey: true }, "zoomIn"],
    ["плюс на немецкой раскладке", { code: "BracketRight", key: "+" }, "zoomIn"],
    ["минус на цифровом блоке", { code: "NumpadSubtract", key: "-" }, "zoomOut"],
    ["ноль", { code: "Digit0", key: "0" }, "reset"],
    ["ноль на цифровом блоке", { code: "Numpad0", key: "0" }, "reset"],
    ["ноль на французской раскладке", { code: "Digit0", key: "à" }, "reset"],
  ])("%s", (_, init, command) => {
    expect(press(init)).toBe(command);
  });

  it.each([
    ["буква", { code: "KeyQ", key: "q" }],
    ["восьмёрка на французской раскладке", { code: "Digit8", key: "_" }],
  ])("чужая клавиша ничего не делает: %s", (_, init) => {
    expect(press(init)).toBeNull();
  });

  it("в длинной легенде стрелки прокручивают список, а остальные клавиши ведут камеру", () => {
    const legend = "<details><summary data-target></summary></details>";
    const height = vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(900);

    expect(press({ code: "ArrowDown" }, legend)).toBeNull();
    expect(press({ code: "ArrowDown", shiftKey: true }, legend)).toBeNull();
    expect(press({ code: "KeyS" }, legend)).toBe("back");

    // список помещается целиком: прокручивать нечего
    height.mockReturnValue(0);
    expect(press({ code: "ArrowDown" }, legend)).toBe("back");
    height.mockRestore();
  });

  it("зажатая стрелка меняет действие вместе с Shift, а другие клавиши нет", () => {
    expect(arrowOf("ArrowLeft", true)).toBe("turnLeft");
    expect(arrowOf("ArrowLeft", false)).toBe("left");
    expect(arrowOf("KeyA", true)).toBeNull();
    expect(arrowOf("forward", false)).toBeNull();
  });

  it.each([
    "<input data-target />",
    "<textarea data-target></textarea>",
    "<select data-target></select>",
    '<div contenteditable="true"><span data-target></span></div>',
    '<div contenteditable=""><span data-target></span></div>',
  ])("клавиши не перехватываются в поле ввода %s", (html) => {
    expect(press({ code: "ArrowUp" }, html)).toBeNull();
    expect(press({ code: "Digit0", key: "0" }, html)).toBeNull();
  });

  it("выключенное редактирование не поле ввода", () => {
    expect(press({ code: "KeyW" }, '<div contenteditable="false" data-target></div>')).toBe(
      "forward",
    );
  });
});
