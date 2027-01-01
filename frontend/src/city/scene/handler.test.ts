// @vitest-environment node
import { describe, expect, it, vi } from "vite-plus/test";
import { cityOf, file } from "../fixtures";
import { createHandler } from "./handler";
import type { Reply, Request } from "./protocol";

const city = cityOf([file("a.ts", 300), file("src/b.ts", 40)]);
const url = "/api/cities/owner/name";
const headers = {
  "X-City-Name": "Owner%2FName",
  "X-City-Branch": "%D0%B2%D0%B5%D1%82%D0%BA%D0%B0%2F1",
  "X-City-Analyzed-At": "2026-12-31T10:00:00Z",
};

function setup(answer: () => Response | Promise<Response> = () => ok(JSON.stringify(city))) {
  const replies: Reply[] = [];
  const sent: Transferable[][] = [];
  const fetcher = vi.fn<typeof fetch>(async () => answer());
  const handle = createHandler((reply, transfer) => {
    sent.push(transfer);
    // как настоящая передача: у отправителя переданные буферы пустеют
    replies.push(structuredClone(reply, { transfer }));
  }, fetcher);
  return { handle, replies, sent, fetcher };
}

const ok = (body: BodyInit, extra: Record<string, string> = {}) =>
  new Response(body, { headers: { ...headers, ...extra } });

const load: Request = { type: "load", url };

describe("обработчик воркера", () => {
  it("скачивает город и декодирует заголовки", async () => {
    const { handle, replies, fetcher } = setup();
    await handle(load);

    expect(fetcher).toHaveBeenCalledWith(url);
    expect(replies).toEqual([
      expect.objectContaining({
        type: "scene",
        name: "Owner/Name",
        branch: "ветка/1",
        analyzedAt: "2026-12-31T10:00:00Z",
        ms: expect.any(Number),
      }),
    ]);
  });

  it("передаёт массивы сцены без копирования и всё равно строит окна", async () => {
    const { handle, replies, sent } = setup();
    await handle(load);
    await handle({ type: "windows", cell: 0 });

    const [scene, windows] = replies;
    if (scene?.type !== "scene" || windows?.type !== "windows") throw new Error("не те ответы");
    const { states, forms, trees, ground, heights } = scene.scene;
    const arrays = [
      ...[...Object.values(forms), ...Object.values(trees)].flatMap((list) => [
        list.matrix,
        list.paint,
        list.plot,
      ]),
      ground.position,
      ground.normal,
      ground.index,
      ground.paint,
      states.floors,
      states.recent,
      states.value,
      heights,
    ];
    expect(sent[0]).toHaveLength(arrays.length);
    expect((sent[0] as ArrayBuffer[]).every((buffer) => buffer.byteLength === 0)).toBe(true);

    expect(windows.cell).toBe(0);
    const lit = Object.values(windows.windows);
    expect(lit.reduce((sum, list) => sum + list.length, 0)).toBe(scene.scene.windows * 16);
    expect(sent[1]).toHaveLength(3);
    expect(scene.scene.windows).toBeGreaterThan(0);
  });

  it("строит город из готовой истории", async () => {
    const { handle, replies, fetcher } = setup();
    await handle({ type: "build", city, name: "owner/measure" });

    expect(fetcher).not.toHaveBeenCalled();
    expect(replies).toEqual([
      expect.objectContaining({
        type: "scene",
        name: "owner/measure",
        branch: "",
        analyzedAt: "",
      }),
    ]);
  });

  const problem = (status: number) => () =>
    new Response('{"reason":"NOT_FOUND"}', {
      status,
      headers: { "Content-Type": "application/problem+json" },
    });

  it.each<[string, string, () => Response | Promise<Response>]>([
    ["404", "not-found", problem(404)],
    ["429", "busy", problem(429)],
    ["502", "network", () => new Response("<html>", { status: 502 })],
    ["сбой fetch", "network", () => Promise.reject(new TypeError("offline"))],
    [
      "обрыв тела",
      "network",
      () =>
        ok(new ReadableStream({ start: (stream) => stream.error(new TypeError("terminated")) })),
    ],
    ["тело не JSON", "network", () => ok('{"buildings":[')],
    ["испорченный заголовок", "network", () => ok("{}", { "X-City-Name": "%E0%A4%A" })],
    ["город неверной формы", "layout", () => ok('{"buildings":1}')],
    ["вместо города null", "layout", () => ok("null")],
  ])("%s: %s", async (_, kind, answer) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { handle, replies } = setup(answer);
    await handle(load);

    expect(replies).toEqual([{ type: "failed", kind }]);
    // в консоль попадает только наша ошибка, а не отказ сервера или сети
    expect(log).toHaveBeenCalledTimes(kind === "layout" ? 1 : 0);
    log.mockRestore();
  });

  it("окна без города: отказ именно этой клетки", async () => {
    const { handle, replies } = setup();
    await handle({ type: "windows", cell: 3 });

    expect(replies).toEqual([{ type: "failed", kind: "layout", cell: 3 }]);
  });

  it("после неудачной загрузки окна прежнего города не отдаются", async () => {
    let status = 200;
    const { handle, replies } = setup(() =>
      status === 200 ? ok(JSON.stringify(city)) : new Response("", { status }),
    );
    await handle(load);
    status = 404;
    await handle(load);
    await handle({ type: "windows", cell: 0 });

    expect(replies.at(-1)).toEqual({ type: "failed", kind: "layout", cell: 0 });
  });
});
