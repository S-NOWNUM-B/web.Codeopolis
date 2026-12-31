import { fireEvent, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import type { CityControls } from "./actions";
import { Controls } from "./controls";

const handle = () => ({ hold: vi.fn(), release: vi.fn(), reset: vi.fn(), look: vi.fn() });

function Panel({ city = handle() }: { city?: CityControls }) {
  const controls = useRef<CityControls>(city);
  return <Controls controls={controls} />;
}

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
});
