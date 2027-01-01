import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { watchPointer } from "./pointer";

const cleanups: Array<() => void> = [];
afterEach(() => cleanups.splice(0).forEach((stop) => stop()));

function open() {
  const element = document.createElement("canvas");
  const point = vi.fn();
  const stop = watchPointer(element, point);
  cleanups.push(stop);
  const send = (type: string, x: number, y: number, buttons = 0) =>
    element.dispatchEvent(
      new PointerEvent(type, { isPrimary: true, clientX: x, clientY: y, buttons }),
    );
  return { point, send, stop };
}

describe("указатель над холстом", () => {
  it("движение без кнопок показывает место, уход убирает", () => {
    const { point, send } = open();

    send("pointermove", 30, 40);
    expect(point).toHaveBeenLastCalledWith({ x: 30, y: 40 });
    send("pointerleave", 0, 0);
    expect(point).toHaveBeenLastCalledWith(null);
  });

  it("при зажатой кнопке подсказки нет", () => {
    const { point, send } = open();

    send("pointerdown", 30, 40, 1);
    send("pointermove", 32, 40, 1);

    expect(point.mock.calls.every(([at]) => at === null)).toBe(true);
  });

  it("нажатие на месте показывает, после поворота отпускание не открывает", () => {
    const { point, send } = open();

    send("pointerdown", 30, 40, 1);
    send("pointerup", 32, 41);
    send("click", 32, 41);
    expect(point).toHaveBeenLastCalledWith({ x: 32, y: 41 });

    point.mockClear();
    send("pointerdown", 30, 40, 1);
    send("pointermove", 90, 40, 1);
    // палец вернулся туда же, но это всё равно был поворот
    send("pointermove", 30, 40, 1);
    send("pointerup", 30, 40);
    send("click", 30, 40);
    expect(point.mock.calls.every(([at]) => at === null)).toBe(true);
  });

  it("после остановки молчит", () => {
    const { point, send, stop } = open();
    stop();

    send("pointermove", 30, 40);

    expect(point).not.toHaveBeenCalled();
  });
});
