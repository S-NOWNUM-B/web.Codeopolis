import { render, screen } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { describe, expect, it } from "vite-plus/test";
import { App } from "./App";
import { routes } from "./routes";

function open(path: string) {
  render(<App router={createMemoryRouter(routes, { initialEntries: [path] })} />);
}

describe("маршруты", () => {
  it.each([
    ["/", "Codeopolis"],
    ["/app", "Города пока нет"],
    ["/missing", "Страница не найдена"],
    ["/dev/gallery", "Галерея"],
  ])("открывает %s", async (path, heading) => {
    open(path);
    expect(await screen.findByRole("heading", { level: 1, name: heading })).toBeDefined();
  });

  it("берёт тему из адреса", async () => {
    open("/?theme=dark");
    await screen.findByRole("heading", { level: 1 });
    expect(document.documentElement.classList.contains("dark-mode")).toBe(true);
  });
});
