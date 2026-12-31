import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { Loaded, Reply } from "@/city/scene/protocol";
import { CityError, openCity, useCityConnection } from "./cities";

class FakeWorker extends EventTarget {
  postMessage = vi.fn();
  terminate = vi.fn();
  reply(data: Reply) {
    this.dispatchEvent(new MessageEvent("message", { data }));
  }
  crash() {
    this.dispatchEvent(new Event("error"));
  }
}

function setup() {
  const workers: FakeWorker[] = [];
  const spawn = vi.fn(() => {
    const worker = new FakeWorker();
    workers.push(worker);
    return worker as unknown as Worker;
  });
  const connection = openCity("Owner", "a b", spawn);
  const worker = (at = 0) => workers[at]!;
  return { connection, spawn, worker };
}

// соединению содержимое сцены не важно
const loaded = { scene: {}, name: "Owner/Name", branch: "main", analyzedAt: "", ms: 1 } as Loaded;
const scene: Reply = { type: "scene", ...loaded };
const panes = {
  glass: new Float32Array(16),
  lit: new Float32Array(),
  evening: new Float32Array(),
};

const kind = (expected: string) => expect.objectContaining({ kind: expected });

afterEach(() => vi.unstubAllGlobals());

describe("соединение с воркером", () => {
  it("просит город по адресу и отдаёт сцену", async () => {
    const { connection, worker } = setup();
    const result = connection.load();

    expect(worker().postMessage).toHaveBeenCalledWith({
      type: "load",
      url: "/api/cities/Owner/a%20b",
    });
    worker().reply({ type: "ready" });
    worker().reply(scene);
    await expect(result).resolves.toEqual(loaded);
  });

  it("передаёт готовую историю", async () => {
    const { connection, worker } = setup();
    const city = { authors: [], steps: [], buildings: [] };
    const result = connection.build(city, "owner/measure");

    expect(worker().postMessage).toHaveBeenCalledWith({
      type: "build",
      city,
      name: "owner/measure",
    });
    worker().reply(scene);
    await expect(result).resolves.toEqual(loaded);
  });

  it.each(["not-found", "busy", "network", "layout"] as const)(
    "отказ %s отклоняет загрузку, воркер жив",
    async (failure) => {
      const { connection, spawn, worker } = setup();
      const result = connection.load();
      worker().reply({ type: "failed", kind: failure });

      await expect(result).rejects.toBeInstanceOf(CityError);
      await expect(result).rejects.toEqual(kind(failure));
      void connection.load().catch(() => {});
      expect(spawn).toHaveBeenCalledTimes(1);
      expect(worker().terminate).not.toHaveBeenCalled();
    },
  );

  it("падение до ready это network, повтор поднимает новый воркер", async () => {
    const { connection, spawn, worker } = setup();
    const first = connection.load();
    worker().crash();

    await expect(first).rejects.toEqual(kind("network"));
    expect(worker().terminate).toHaveBeenCalled();

    const second = connection.load();
    expect(spawn).toHaveBeenCalledTimes(2);
    // поздний ответ упавшего не должен достаться новому запросу
    worker(0).reply({ type: "failed", kind: "busy" });
    worker(1).reply({ type: "ready" });
    worker(1).reply(scene);
    await expect(second).resolves.toEqual(loaded);
  });

  it("падение после ready это layout, отклоняются и окна", async () => {
    const { connection, spawn, worker } = setup();
    const first = connection.load();
    worker().reply({ type: "ready" });
    worker().reply(scene);
    await first;
    const windows = connection.windows(0);
    worker().crash();

    await expect(windows).rejects.toEqual(kind("layout"));
    // у нового воркера нет города: окна не поднимают его сами
    await expect(connection.windows(0)).rejects.toEqual(kind("layout"));
    expect(spawn).toHaveBeenCalledTimes(1);
    void connection.load().catch(() => {});
    expect(spawn).toHaveBeenCalledTimes(2);
  });

  it("падение после ready во время расчёта это layout", async () => {
    const { connection, worker } = setup();
    const result = connection.load();
    worker().reply({ type: "ready" });
    worker().crash();

    await expect(result).rejects.toEqual(kind("layout"));
  });

  it("ответ, который не удалось прочитать, отклоняет запрос, а не оставляет ждать вечно", async () => {
    const { connection, worker } = setup();
    const result = connection.load();
    worker().reply({ type: "ready" });
    worker().dispatchEvent(new MessageEvent("messageerror"));

    expect(worker().terminate).toHaveBeenCalled();
    await expect(result).rejects.toEqual(kind("layout"));
  });

  it("окна: повторный вызов ждёт то же обещание, отказ касается только своей клетки", async () => {
    const { connection, worker } = setup();
    const first = connection.load();
    worker().reply(scene);
    await first;

    const zero = connection.windows(0);
    const one = connection.windows(1);
    expect(connection.windows(0)).toBe(zero);
    expect(worker().postMessage).toHaveBeenCalledTimes(3);

    worker().reply({ type: "failed", kind: "layout", cell: 1 });
    worker().reply({ type: "windows", cell: 0, windows: panes });
    await expect(one).rejects.toEqual(kind("layout"));
    await expect(zero).resolves.toBe(panes);

    void connection.windows(0).catch(() => {});
    expect(worker().postMessage).toHaveBeenCalledTimes(4);
  });

  it("close отклоняет ждущие, останавливает воркер и глушит поздние ответы", async () => {
    const { connection, spawn, worker } = setup();
    const load = connection.load();
    const windows = connection.windows(0);
    connection.close();

    await expect(load).rejects.toBeInstanceOf(CityError);
    await expect(windows).rejects.toBeInstanceOf(CityError);
    expect(worker().terminate).toHaveBeenCalledTimes(1);

    worker().reply(scene);
    worker().reply({ type: "windows", cell: 0, windows: panes });
    await expect(connection.load()).rejects.toBeInstanceOf(CityError);
    expect(spawn).toHaveBeenCalledTimes(1);
  });
});

describe("useCityConnection", () => {
  it("отписка и смена репозитория закрывают соединение", async () => {
    const workers: FakeWorker[] = [];
    vi.stubGlobal(
      "Worker",
      class extends FakeWorker {
        constructor() {
          super();
          workers.push(this);
        }
      },
    );
    const { result, rerender, unmount } = renderHook(
      ({ name }) => useCityConnection("owner", name),
      { initialProps: { name: "one" } },
    );
    const one = result.current!;
    const first = one.load();

    rerender({ name: "one" });
    expect(result.current).toBe(one);

    rerender({ name: "two" });
    await expect(first).rejects.toBeInstanceOf(CityError);
    expect(workers[0]!.terminate).toHaveBeenCalled();
    const two = result.current!;
    expect(two.id).not.toBe(one.id);

    const second = two.load();
    unmount();
    await expect(second).rejects.toBeInstanceOf(CityError);
    expect(workers[1]!.terminate).toHaveBeenCalled();
    expect(workers).toHaveLength(2);
  });
});
