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
    ["/dev/gallery", "Основы"],
    ["/dev/gallery/actions", "Действия"],
    ["/dev/gallery/inputs", "Ввод"],
    ["/dev/gallery/display", "Отображение"],
    ["/dev/gallery/feedback", "Отклик"],
    ["/dev/gallery/city", "Город"],
    ["/dev/gallery/nothing", "Страница не найдена"],
    ["/dev/mock/landing", "Главный экран"],
    ["/dev/frame/landing", "Ваш репозиторий как город"],
    ["/dev/mock/states", "Сбои и загрузка"],
    ["/dev/frame/states", "Здесь пустой участок"],
    ["/dev/frame/states?state=server", "Сервер не отвечает"],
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
