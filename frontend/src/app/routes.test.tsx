import { render, screen } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { App } from "./App";
import { routes } from "./routes";

function open(path: string) {
  render(<App router={createMemoryRouter(routes, { initialEntries: [path] })} />);
}

describe("маршруты", () => {
  it.each([
    ["/", "Ваш репозиторий как город"],
    ["/missing", "Здесь пустой участок"],
    ["/dev/gallery", "Основы"],
    ["/dev/gallery/actions", "Действия"],
    ["/dev/gallery/inputs", "Ввод"],
    ["/dev/gallery/display", "Отображение"],
    ["/dev/gallery/feedback", "Отклик"],
    ["/dev/gallery/city", "Город"],
    ["/dev/gallery/nothing", "Здесь пустой участок"],
    ["/dev/mock/landing", "Главный экран"],
    ["/dev/frame/landing", "Ваш репозиторий как город"],
    ["/dev/measure", "Замер"],
    ["/dev/mock/states", "Сбои и загрузка"],
    ["/dev/frame/states", "Здесь пустой участок"],
    ["/dev/frame/states?state=server", "Сервер не отвечает"],
  ])("открывает %s", async (path, heading) => {
    open(path);
    expect(await screen.findByRole("heading", { level: 1, name: heading })).toBeDefined();
  });

  it("вместо упавшего экрана показывает свой экран сбоя", async () => {
    // React пишет пойманную ошибку в консоль, в отчёте тестов она только мешает
    const silence = vi.spyOn(console, "error").mockImplementation(() => {});
    const [root] = routes;
    const [boundary] = root?.children ?? [];
    const broken = {
      path: "broken",
      Component: () => {
        throw new Error("сломалось");
      },
    };
    const children = [{ ...boundary, children: [broken] }];

    const router = createMemoryRouter([{ ...root, children }] as typeof routes, {
      initialEntries: ["/broken"],
    });
    render(<App router={router} />);

    expect(await screen.findByRole("heading", { name: "Что-то сломалось" })).toBeDefined();
    silence.mockRestore();
  });

  it("берёт тему из адреса", async () => {
    open("/?theme=dark");
    await screen.findByRole("heading", { level: 1 });
    expect(document.documentElement.classList.contains("dark-mode")).toBe(true);
  });
});
