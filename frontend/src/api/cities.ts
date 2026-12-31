// соединение страницы с воркером города
import { useMemo, useSyncExternalStore } from "react";
import type { City } from "@/city/history";
import type { Failure, Loaded, Reply, Request } from "@/city/scene/protocol";
import type { Windows } from "@/city/scene/sink";

export class CityError extends Error {
  readonly kind: Failure;

  constructor(kind: Failure) {
    super(kind);
    this.kind = kind;
  }
}

export interface CityConnection {
  // отличает соединения друг от друга в ключе запроса
  readonly id: number;
  load(): Promise<Loaded>;
  // следующий город просить после ответа: пока сцена ждётся, вызов отдаёт её же
  build(city: City, name: string): Promise<Loaded>;
  // пока ждём, повторный вызов отдаёт то же обещание; свойством, потому что сцена берёт его без объекта
  windows: (cell: number) => Promise<Windows>;
  // останавливает воркер и отклоняет ждущие
  close(): void;
}

const spawnWorker = () =>
  new Worker(new URL("../city/scene/city.worker.ts", import.meta.url), { type: "module" });

let lastId = 0;

// Promise.withResolvers появился в ES2024, а lib проекта ES2023
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: CityError) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

type Deferred<T> = ReturnType<typeof deferred<T>>;

export function openCity(
  owner: string,
  name: string,
  spawn: () => Worker = spawnWorker,
): CityConnection {
  const url = `/api/cities/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`;
  let worker: Worker | undefined;
  let ready = false;
  let closed = false;
  // у ответа со сценой нет номера, поэтому ждётся только одна
  let scene: Deferred<Loaded> | undefined;
  const cells = new Map<number, Deferred<Windows>>();

  function reject(kind: Failure) {
    const waiting = [scene, ...cells.values()];
    scene = undefined;
    cells.clear();
    for (const request of waiting) request?.reject(new CityError(kind));
  }

  function stop() {
    worker?.terminate();
    worker = undefined;
    ready = false;
  }

  function receive(reply: Reply) {
    if (reply.type === "ready") {
      ready = true;
    } else if (reply.type === "scene") {
      const { type: _, ...loaded } = reply;
      scene?.resolve(loaded);
      scene = undefined;
    } else if (reply.type === "windows") {
      cells.get(reply.cell)?.resolve(reply.windows);
      cells.delete(reply.cell);
    } else if (reply.cell === undefined) {
      scene?.reject(new CityError(reply.kind));
      scene = undefined;
    } else {
      cells.get(reply.cell)?.reject(new CityError(reply.kind));
      cells.delete(reply.cell);
    }
  }

  function start() {
    const started = spawn();
    // остановленный воркер мог успеть поставить сообщение в очередь
    started.addEventListener("message", ({ data }: MessageEvent<Reply>) => {
      if (started === worker) receive(data);
    });
    const fail = () => {
      if (started !== worker) return;
      // до ready не скачался сам файл воркера, после упал расчёт
      const kind = ready ? "layout" : "network";
      stop();
      reject(kind);
    };
    started.addEventListener("error", fail);
    // ответ не прочитался, например не хватило памяти: другого уже не будет
    started.addEventListener("messageerror", fail);
    return started;
  }

  function send(request: Request): Promise<Loaded> {
    if (closed) return Promise.reject(new CityError("network"));
    if (scene) return scene.promise;
    // сначала отправка: исключение в ней не должно оставить вечно ждущий запрос
    worker ??= start();
    worker.postMessage(request);
    scene = deferred<Loaded>();
    return scene.promise;
  }

  return {
    id: ++lastId,
    load: () => send({ type: "load", url }),
    build: (city, cityName) => send({ type: "build", city, name: cityName }),
    windows(cell) {
      const known = cells.get(cell);
      if (known) return known.promise;
      // новый воркер не знает города, поднимать его ради окон незачем
      if (!worker) return Promise.reject(new CityError("layout"));
      const waiting = deferred<Windows>();
      cells.set(cell, waiting);
      worker.postMessage({ type: "windows", cell } satisfies Request);
      return waiting.promise;
    },
    close() {
      closed = true;
      stop();
      reject("network");
    },
  };
}

// воркер живёт, пока на соединение подписаны: уход со страницы его останавливает
export function useCityConnection(owner: string, name: string): CityConnection | null {
  const store = useMemo(() => {
    let connection: CityConnection | null = null;
    return {
      subscribe: (changed: () => void) => {
        connection = openCity(owner, name);
        changed();
        return () => {
          connection?.close();
          connection = null;
        };
      },
      read: () => connection,
    };
  }, [owner, name]);

  return useSyncExternalStore(store.subscribe, store.read);
}
