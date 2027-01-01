import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { App } from "@/app/App";
import { routes } from "@/app/routes";
// заранее, чтобы ленивый маршрут города не ждал разбора three дольше, чем ждут проверки
import "./CityPage";
import { LandingPage } from "./LandingPage";

// в jsdom нет EventSource: подмена запоминает подписки и даёт слать события вручную
class Stream extends EventTarget {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSED = 2;
  static opened: Stream[] = [];
  readyState = Stream.OPEN;
  readonly url: string;

  constructor(url: string) {
    super();
    this.url = url;
    Stream.opened.push(this);
  }

  close() {
    this.readyState = Stream.CLOSED;
  }

  send(event: string, data: unknown) {
    act(() => {
      this.dispatchEvent(new MessageEvent(event, { data: JSON.stringify(data) }));
    });
  }

  // CLOSED значит, что браузер сам подключаться больше не будет
  break(readyState: number) {
    this.readyState = readyState;
    act(() => {
      this.dispatchEvent(new Event("error"));
    });
  }
}

const response = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

const accepted = () => response(202, { owner: "a", name: "b" });

const answer = (status: number, body: unknown) =>
  vi.fn(() => Promise.resolve(response(status, body)));

const textbox = () => screen.findByRole("textbox", { name: "Ссылка на репозиторий" });

function press() {
  fireEvent.click(screen.getByRole("button", { name: "Построить город" }));
}

async function submit(link: string) {
  const router = createMemoryRouter(routes);
  const view = render(<App router={router} />);
  fireEvent.change(await textbox(), { target: { value: link } });
  press();
  return { ...view, router };
}

// после итога страница уходит на город
const arrived = (router: ReturnType<typeof createMemoryRouter>, stale: boolean) =>
  waitFor(() =>
    expect(router.state.location).toMatchObject({
      pathname: "/app/a/b",
      state: { stale, analyzedAt: "2026-12-30T10:00:00Z" },
    }),
  );

const announced = (text: string) =>
  waitFor(() => expect(screen.getByRole("status").textContent).toBe(text));

// кнопка на время разбора меняет подпись и возвращает её после итога
const idle = () => screen.findByRole("button", { name: "Построить город" });

async function stream(index = 0) {
  await waitFor(() => expect(Stream.opened.length).toBeGreaterThan(index));
  return Stream.opened[index]!;
}

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

const serverDown = "Сервер не отвечает, попробуйте позже";
const jobGone = "Разбор прервался, отправьте ссылку ещё раз";

describe("главный экран", () => {
  beforeEach(() => {
    Stream.opened = [];
    vi.stubGlobal("EventSource", Stream);
    // на странице города без WebGL воркер не нужен
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    // паузы между повторами не ждём по-настоящему
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    onlineManager.setOnline(true);
  });

  it("отправляет ссылку и открывает поток принятого репозитория", async () => {
    const send = vi.fn(() => Promise.resolve(accepted()));
    vi.stubGlobal("fetch", send);
    await submit("https://github.com/a/b");

    expect((await stream()).url).toBe("/api/analyses/a/b/events");
    expect(send).toHaveBeenCalledWith(
      "/api/analyses",
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: '{"url":"https://github.com/a/b"}',
      }),
    );
  });

  it.each([
    [{ stage: "CHECKING" }, "Проверяем репозиторий"],
    [{ stage: "DOWNLOADING", done: 120, total: 400 }, "Скачиваем репозиторий: 120 из 400"],
    [{ stage: "RESOLVING", done: 7 }, "Распаковываем историю: 7"],
    [{ stage: "ANALYZING", done: 0, total: 12 }, "Читаем историю: 0 из 12"],
    [{ stage: "SAVING" }, "Сохраняем город"],
  ])("показывает этап %o", async (progress, text) => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(accepted())),
    );
    await submit("https://github.com/a/b");

    (await stream()).send("progress", progress);

    await announced(text);
  });

  it.each([false, true])(
    "после итога со stale=%s переходит на город и закрывает поток",
    async (stale) => {
      vi.stubGlobal(
        "fetch",
        vi.fn(() => Promise.resolve(accepted())),
      );
      const { router } = await submit("https://github.com/a/b");
      const events = await stream();

      events.send("done", { analyzedAt: "2026-12-30T10:00:00Z", stale });

      await arrived(router, stale);
      expect(events.readyState).toBe(Stream.CLOSED);
    },
  );

  it("пока грузится страница города, форма занята и вторую отправку не принимает", async () => {
    const send = vi.fn(() => Promise.resolve(accepted()));
    vi.stubGlobal("fetch", send);
    let open = () => {};
    const slow = new Promise<{ Component: () => null }>((resolve) => {
      open = () => resolve({ Component: () => null });
    });
    const router = createMemoryRouter([
      { index: true, Component: LandingPage },
      { path: "app/:owner/:name", lazy: () => slow },
    ]);
    render(<App router={router} />);
    fireEvent.change(await textbox(), { target: { value: "https://github.com/a/b" } });
    press();
    (await stream()).send("done", { analyzedAt: "2026-12-30T10:00:00Z", stale: false });
    await waitFor(() => expect(router.state.navigation.state).toBe("loading"));

    fireEvent.submit((await textbox()).closest("form")!);
    await pass(100);

    expect(screen.queryByRole("button", { name: "Построить город" })).toBeNull();
    expect(send).toHaveBeenCalledTimes(1);
    open();
    await waitFor(() => expect(router.state.location.pathname).toBe("/app/a/b"));
  });

  it.each([
    ["a/b.js", "https://github.com/a/b.js"],
    ["my-org/my_repo", "https://github.com/my-org/my_repo"],
    ["a", ""],
    ["a/b/c", ""],
    ["a/b?x=1", ""],
    ["https://evil.example/a", ""],
  ])("из ?repo=%s заполняет поле: «%s»", async (repo, value) => {
    const router = createMemoryRouter(routes, {
      initialEntries: [`/?repo=${encodeURIComponent(repo)}`],
    });
    render(<App router={router} />);

    expect(((await textbox()) as HTMLInputElement).value).toBe(value);
  });

  it.each([
    [{ reason: "INVALID_LINK" }, "Нужна полная ссылка на публичный репозиторий GitHub"],
    [{ reason: "NOT_FOUND" }, "Репозиторий не найден или закрыт"],
    [{ reason: "EMPTY" }, "В репозитории пока нет коммитов"],
    [{ reason: "NO_FILES" }, "В репозитории нет файлов, строить не из чего"],
    [{ reason: "TIMEOUT" }, "Не успели разобрать репозиторий, попробуйте ещё раз"],
    [{ reason: "UNAVAILABLE" }, "GitHub не отвечает, попробуйте позже"],
    [
      { reason: "BUSY" },
      "Сервер занят или ваш прошлый разбор ещё идёт, попробуйте через несколько минут",
    ],
    [{ reason: "INTERNAL" }, "Не получилось разобрать репозиторий, ошибка на нашей стороне"],
    [{ reason: "TOO_LARGE", limit: "SIZE" }, "Репозиторий слишком большой"],
    [{ reason: "TOO_LARGE", limit: "COMMITS" }, "Слишком много коммитов"],
    [{ reason: "TOO_LARGE", limit: "FILES" }, "Слишком много файлов"],
    [{ reason: "TOO_LARGE", limit: "DEPTH" }, "Слишком глубокие папки"],
    [{ reason: "TOO_LARGE", limit: "EVENTS" }, "Слишком много изменений в истории"],
    [{ reason: "TOO_LARGE", limit: "PATHS" }, "Слишком много разных путей в истории"],
    [{ reason: "TOO_LARGE", limit: "PATHS_LENGTH" }, "Пути файлов в сумме слишком длинные"],
    [{ reason: "TOO_LARGE", limit: "PATH_LENGTH" }, "Слишком длинный путь к файлу"],
    [{ reason: "TOO_LARGE", limit: "AUTHORS" }, "Слишком много авторов"],
    [{ reason: "TOO_LARGE", limit: "CITY_SIZE" }, "Город получается слишком большим"],
  ])("на отказ %o показывает причину и не повторяет", async (failure, text) => {
    const send = vi.fn(() => Promise.resolve(accepted()));
    vi.stubGlobal("fetch", send);
    await submit("https://github.com/a/b");
    const events = await stream();

    events.send("failed", failure);

    await announced(text);
    expect(events.readyState).toBe(Stream.CLOSED);
    await pass(60_000);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it.each([
    [400, { reason: "INVALID_LINK" }, "Нужна полная ссылка на публичный репозиторий GitHub"],
    [
      429,
      { reason: "BUSY" },
      "Сервер занят или ваш прошлый разбор ещё идёт, попробуйте через несколько минут",
    ],
    [500, {}, serverDown],
  ])("на ответ %i показывает причину без потока", async (status, body, text) => {
    const send = answer(status, body);
    vi.stubGlobal("fetch", send);
    await submit("https://github.com/a/b");

    // причина объявляется в живой области, иначе программа чтения с экрана её пропустит
    await announced(text);
    await pass(60_000);
    expect(send).toHaveBeenCalledTimes(1);
    expect(Stream.opened).toHaveLength(0);
  });

  it("повторяет запрос той же ссылки после отказа", async () => {
    const send = answer(429, { reason: "BUSY" });
    vi.stubGlobal("fetch", send);
    await submit("https://github.com/a/b");
    await announced(
      "Сервер занят или ваш прошлый разбор ещё идёт, попробуйте через несколько минут",
    );

    press();

    await waitFor(() => expect(send).toHaveBeenCalledTimes(2));
  });

  it("понимает отказ прокси по частоте запросов", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(new Response("<html></html>", { status: 429 }))),
    );
    await submit("https://github.com/a/b");

    await announced(
      "Сервер занят или ваш прошлый разбор ещё идёт, попробуйте через несколько минут",
    );
  });

  it("без сети не крутит загрузку бесконечно", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new TypeError("offline"))),
    );
    onlineManager.setOnline(false);
    await submit("https://github.com/a/b");

    await announced(serverDown);
  });

  it.each([
    ["задание пропало", (events: Stream) => events.send("failed", { reason: "JOB_GONE" }), jobGone],
    ["поток закрыт", (events: Stream) => events.break(Stream.CLOSED), serverDown],
  ])("когда %s, шлёт ссылку заново не больше трёх раз с паузой", async (_, lose, text) => {
    const send = vi.fn(() => Promise.resolve(accepted()));
    vi.stubGlobal("fetch", send);
    await submit("https://github.com/a/b");

    for (let repeat = 1; repeat <= 3; repeat++) {
      const events = await stream(repeat - 1);
      lose(events);
      expect(events.readyState).toBe(Stream.CLOSED);
      await pass(1_000);
      expect(send).toHaveBeenCalledTimes(repeat);
      await pass(1_000);
      await waitFor(() => expect(send).toHaveBeenCalledTimes(repeat + 1));
    }
    lose(await stream(3));

    await announced(text);
    await pass(60_000);
    expect(send).toHaveBeenCalledTimes(4);
  });

  it("не мешает браузеру переподключиться самому", async () => {
    const send = vi.fn(() => Promise.resolve(accepted()));
    vi.stubGlobal("fetch", send);
    await submit("https://github.com/a/b");
    const events = await stream();

    events.break(Stream.CONNECTING);
    await pass(60_000);

    expect(send).toHaveBeenCalledTimes(1);
    expect(events.readyState).toBe(Stream.CONNECTING);
  });

  it("переживает перезапуск сервера: повтор не удался, следующий прошёл", async () => {
    const send = vi
      .fn<() => Promise<Response>>()
      .mockResolvedValueOnce(accepted())
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockResolvedValueOnce(accepted());
    vi.stubGlobal("fetch", send);
    const { router } = await submit("https://github.com/a/b");

    (await stream()).break(Stream.CLOSED);
    await pass(4_000);
    (await stream(1)).send("done", { analyzedAt: "2026-12-30T10:00:00Z", stale: false });

    await arrived(router, false);
    expect(send).toHaveBeenCalledTimes(3);
  });

  it("после потери потока не показывает прежний этап", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(accepted())),
    );
    await submit("https://github.com/a/b");
    const events = await stream();
    events.send("progress", { stage: "ANALYZING", done: 900, total: 1000 });
    await announced("Читаем историю: 900 из 1000");

    events.break(Stream.CLOSED);

    await announced("");
  });

  it("двойная отправка не оставляет поток, который нельзя закрыть", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(accepted())),
    );
    render(<App router={createMemoryRouter(routes)} />);
    fireEvent.change(await textbox(), { target: { value: "https://github.com/a/b" } });
    const form = (await textbox()).closest("form")!;

    // обе отправки приходят раньше, чем мутация сообщит о загрузке
    act(() => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });
    await stream();
    await pass(100);
    fireEvent.change(await textbox(), { target: { value: "https://github.com/a/c" } });

    expect(Stream.opened.map((events) => events.readyState)).toEqual(
      Stream.opened.map(() => Stream.CLOSED),
    );
  });

  it("смена ссылки закрывает поток и убирает этап", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(accepted())),
    );
    await submit("https://github.com/a/b");
    const events = await stream();
    events.send("progress", { stage: "SAVING" });
    await announced("Сохраняем город");

    fireEvent.change(await textbox(), { target: { value: "https://github.com/a/c" } });

    expect(events.readyState).toBe(Stream.CLOSED);
    await announced("");
    await idle();
  });

  it("смена ссылки во время паузы отменяет повтор", async () => {
    const send = vi.fn(() => Promise.resolve(accepted()));
    vi.stubGlobal("fetch", send);
    await submit("https://github.com/a/b");
    (await stream()).break(Stream.CLOSED);

    fireEvent.change(await textbox(), { target: { value: "https://github.com/a/c" } });
    await pass(60_000);

    expect(send).toHaveBeenCalledTimes(1);
    await announced("");
  });

  it("смена ссылки до ответа сервера не открывает поток", async () => {
    let reply: (answer: Response) => void = () => {};
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>((resolve) => (reply = resolve))),
    );
    await submit("https://github.com/a/b");

    fireEvent.change(await textbox(), { target: { value: "https://github.com/a/c" } });
    reply(accepted());
    await pass(1_000);

    expect(Stream.opened).toHaveLength(0);
  });

  it("уход со страницы закрывает поток", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(accepted())),
    );
    const view = await submit("https://github.com/a/b");
    const events = await stream();

    view.unmount();

    expect(events.readyState).toBe(Stream.CLOSED);
  });
});
