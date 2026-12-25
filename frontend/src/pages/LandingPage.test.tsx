import { onlineManager } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { App } from "@/app/App";
import { routes } from "@/app/routes";

async function submit(link: string) {
  render(<App router={createMemoryRouter(routes)} />);
  fireEvent.change(await screen.findByRole("textbox", { name: "Ссылка на репозиторий" }), {
    target: { value: link },
  });
  fireEvent.click(screen.getByRole("button", { name: "Построить город" }));
}

const answer = (status: number, body: unknown) =>
  vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status })));

describe("главный экран", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    onlineManager.setOnline(true);
  });

  const announced = (text: string) =>
    waitFor(() => expect(screen.getByRole("status").textContent).toBe(text));

  it("отправляет ссылку и показывает ветку и число коммитов", async () => {
    const send = answer(200, { branch: "main", commits: 12 });
    vi.stubGlobal("fetch", send);
    await submit("https://github.com/a/b");

    expect(await screen.findByText("Репозиторий принят: ветка main, коммитов 12")).toBeDefined();
    expect(send).toHaveBeenCalledWith(
      "/api/repositories/check",
      expect.objectContaining({ method: "POST", body: '{"url":"https://github.com/a/b"}' }),
    );
  });

  it.each([
    [400, { reason: "INVALID_LINK" }, "Нужна полная ссылка на публичный репозиторий GitHub"],
    [404, { reason: "NOT_FOUND" }, "Репозиторий не найден или закрыт"],
    [422, { reason: "EMPTY" }, "В репозитории пока нет коммитов"],
    [422, { reason: "TOO_LARGE", limit: "COMMITS" }, "Слишком много коммитов"],
    [504, { reason: "TIMEOUT" }, "Не успели скачать репозиторий, попробуйте ещё раз"],
    [429, { reason: "BUSY" }, "Сервер занят, попробуйте через минуту"],
    [502, { reason: "UNAVAILABLE" }, "GitHub не отвечает, попробуйте позже"],
    [500, {}, "Сервер не отвечает, попробуйте позже"],
  ])("на ответ %i показывает причину", async (status, body, text) => {
    vi.stubGlobal("fetch", answer(status, body));
    await submit("https://github.com/a/b");

    // причина объявляется в живой области, иначе программа чтения с экрана её пропустит
    await announced(text);
  });

  it("повторяет запрос той же ссылки после отказа", async () => {
    const send = vi.fn(() =>
      Promise.resolve(new Response(JSON.stringify({ reason: "BUSY" }), { status: 429 })),
    );
    vi.stubGlobal("fetch", send);
    await submit("https://github.com/a/b");
    await announced("Сервер занят, попробуйте через минуту");

    fireEvent.click(screen.getByRole("button", { name: "Построить город" }));

    await waitFor(() => expect(send).toHaveBeenCalledTimes(2));
  });

  it("понимает отказ прокси по частоте запросов", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(new Response("<html></html>", { status: 429 }))),
    );
    await submit("https://github.com/a/b");

    await announced("Сервер занят, попробуйте через минуту");
  });

  it("без сети не крутит загрузку бесконечно", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new TypeError("offline"))),
    );
    onlineManager.setOnline(false);
    await submit("https://github.com/a/b");

    await announced("Сервер не отвечает, попробуйте позже");
  });

  it("переживает обрыв сети", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new TypeError("offline"))),
    );
    await submit("https://github.com/a/b");

    await announced("Сервер не отвечает, попробуйте позже");
  });
});
