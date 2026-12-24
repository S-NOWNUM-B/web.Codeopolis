import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { Button } from "./button";

describe("кнопка-ссылка", () => {
  it("ведёт по адресу", () => {
    render(<Button href="/app">Открыть</Button>);
    expect(screen.getByRole("link").getAttribute("href")).toBe("/app");
  });

  // pointer-events-none не мешает нажать Enter, поэтому проверяется сам адрес
  it("при загрузке не открывается и с клавиатуры", () => {
    render(
      <Button href="/app" isLoading>
        Открыть
      </Button>,
    );
    const link = screen.getByRole("link");
    expect(link.getAttribute("href")).toBeNull();
    expect(link.getAttribute("aria-disabled")).toBe("true");
  });
});
