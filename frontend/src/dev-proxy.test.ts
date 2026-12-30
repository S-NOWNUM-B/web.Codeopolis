// @vitest-environment node
import { createServer as createHttpServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createServer } from "vite-plus";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { apiProxy } from "../dev-proxy";

const port = (server: Server) => (server.address() as AddressInfo).port;

describe("прокси разработки", () => {
  const closers: (() => unknown)[] = [];

  afterEach(async () => {
    for (const close of closers.splice(0)) await close();
  });

  it("обрывает поток браузеру, когда бэкенд пропал посреди него", async () => {
    let drop = () => {};
    const backend = createHttpServer((_, response) => {
      response.writeHead(200, { "Content-Type": "text/event-stream" });
      response.write(":\n\n");
      drop = () => response.socket?.destroy();
    });
    await new Promise<void>((resolve) => backend.listen(0, "127.0.0.1", resolve));
    closers.push(() => backend.close());

    const dev = await createServer({
      configFile: false,
      logLevel: "silent",
      optimizeDeps: { noDiscovery: true },
      server: {
        host: "127.0.0.1",
        port: 0,
        ws: false,
        proxy: { "/api": apiProxy(`http://127.0.0.1:${port(backend)}`) },
      },
    });
    closers.push(() => dev.close());
    await dev.listen();

    const response = await fetch(`http://127.0.0.1:${port(dev.httpServer as Server)}/api/events`, {
      signal: AbortSignal.timeout(3_000),
    });
    const body = response.body!.getReader();
    await body.read();
    drop();

    // без закрытия чтение висело бы до срока запроса
    const end = await body.read().then(
      ({ done }) => (done ? "закрыт" : "данные"),
      (error: Error) => (error.name === "TimeoutError" ? "висит" : "закрыт"),
    );
    expect(end).toBe("закрыт");
  });
});
