import { fireEvent, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { CityControls } from "./actions";
import { Controls, useWheelMode } from "./controls";

const handle = () => ({ hold: vi.fn(), release: vi.fn(), reset: vi.fn(), look: vi.fn() });

function Panel({ city = handle() }: { city?: CityControls }) {
  const controls = useRef<CityControls>(city);
  const [wheel, setWheel] = useWheelMode();
  return <Controls controls={controls} wheel={wheel} onWheelChange={setWheel} />;
}

const toggle = () => screen.getByRole("button", { name: "Колесо приближает" });
const pressed = () => toggle().getAttribute("aria-pressed");

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("пульт", () => {
  it("кнопка ведёт камеру, пока нажата", () => {
    const city = handle();
    render(<Panel city={city} />);
    const button = screen.getByRole("button", { name: "Вперёд" });

    fireEvent.keyDown(button, { key: "Enter" });
    expect(city.hold).toHaveBeenCalledWith("forward");
    expect(city.release).not.toHaveBeenCalled();
    fireEvent.keyUp(button, { key: "Enter" });

    expect(city.release).toHaveBeenCalledWith("forward");
  });

  it("возвращает исходный вид", () => {
    const city = handle();
    render(<Panel city={city} />);

    fireEvent.click(screen.getByRole("button", { name: "Вернуть исходный вид" }));

    expect(city.reset).toHaveBeenCalledOnce();
  });

  it("выбор колеса переживает перезагрузку", () => {
    const first = render(<Panel />);
    expect(pressed()).toBe("false");
    fireEvent.click(toggle());
    expect(pressed()).toBe("true");

    first.unmount();
    render(<Panel />);

    expect(pressed()).toBe("true");
    fireEvent.click(toggle());
    expect(localStorage.getItem("cp-wheel")).toBe("pan");
  });

  it("мусор в хранилище читается как «двигает»", () => {
    localStorage.setItem("cp-wheel", "{broken");

    render(<Panel />);

    expect(pressed()).toBe("false");
  });

  it("без доступа к хранилищу пульт работает", () => {
    const denied = () => {
      throw new DOMException("denied", "SecurityError");
    };
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(denied);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(denied);

    render(<Panel />);
    expect(pressed()).toBe("false");
    fireEvent.click(toggle());

    expect(pressed()).toBe("true");
  });
});
