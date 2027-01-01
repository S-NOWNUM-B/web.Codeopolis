// работа воркера без самого воркера: скачать город, собрать сцену, отдать окна клетки
import type { City } from "../history";
import { buildScene, type SceneData } from "./build";
import type { Failure, Reply, Request } from "./protocol";

type Post = (reply: Reply, transfer: Transferable[]) => void;

interface Source {
  city: City;
  name: string;
  branch: string;
  analyzedAt: string;
}

class Refusal extends Error {
  readonly kind: Failure;

  constructor(kind: Failure) {
    super(kind);
    this.kind = kind;
  }
}

async function download(url: string, fetcher: typeof fetch): Promise<Source> {
  try {
    const response = await fetcher(url);
    if (response.status === 404) throw new Refusal("not-found");
    if (response.status === 429) throw new Refusal("busy");
    if (!response.ok) throw new Refusal("network");
    const header = (key: string) => response.headers.get(key) ?? "";
    return {
      name: decodeURIComponent(header("X-City-Name")),
      branch: decodeURIComponent(header("X-City-Branch")),
      analyzedAt: header("X-City-Analyzed-At"),
      // форму тела не проверяем: на чужой форме упадёт сборка
      city: (await response.json()) as City,
    };
  } catch (error) {
    throw error instanceof Refusal ? error : new Refusal("network");
  }
}

// план не копируется в список: участки это объекты и уходят копией
function buffersOf({ forms, trees, ground, states, heights }: SceneData): Transferable[] {
  return [
    ...[...Object.values(forms), ...Object.values(trees)].flatMap(({ matrix, paint, plot }) => [
      matrix,
      paint,
      plot,
    ]),
    ground.position,
    ground.normal,
    ground.index,
    ground.paint,
    states.floors,
    states.recent,
    states.value,
    heights,
  ].map((array) => array.buffer as ArrayBuffer);
}

export function createHandler(post: Post, fetcher: typeof fetch = fetch) {
  let windowsOf: ReturnType<typeof buildScene>["windowsOf"] | undefined;

  return async (request: Request): Promise<void> => {
    try {
      if (request.type === "windows") {
        if (!windowsOf) throw new Refusal("layout");
        const windows = windowsOf(request.cell);
        post(
          { type: "windows", cell: request.cell, windows },
          Object.values(windows).map((list) => list.buffer as ArrayBuffer),
        );
        return;
      }
      // окна прежнего города не должны достаться новому запросу
      windowsOf = undefined;
      const source: Source =
        request.type === "load"
          ? await download(request.url, fetcher)
          : { city: request.city, name: request.name, branch: "", analyzedAt: "" };
      const started = performance.now();
      const built = buildScene(source.city, source.name);
      const ms = performance.now() - started;
      windowsOf = built.windowsOf;
      const { name, branch, analyzedAt } = source;
      post(
        { type: "scene", scene: built.scene, name, branch, analyzedAt, ms },
        buffersOf(built.scene),
      );
    } catch (error) {
      // причина сбоя расчёта на страницу не уходит, а без неё его не разобрать
      if (!(error instanceof Refusal)) console.error(error);
      const kind = error instanceof Refusal ? error.kind : "layout";
      const cell = request.type === "windows" ? { cell: request.cell } : {};
      post({ type: "failed", kind, ...cell }, []);
    }
  };
}
