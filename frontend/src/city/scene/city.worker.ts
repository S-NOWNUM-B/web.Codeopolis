import { createHandler } from "./handler";
import type { Reply, Request } from "./protocol";

const handle = createHandler((reply, transfer) => self.postMessage(reply, { transfer }));

self.addEventListener("message", ({ data }: MessageEvent<Request>) => void handle(data));
// по этому сообщению страница отличает нескачанный файл воркера от падения расчёта
self.postMessage({ type: "ready" } satisfies Reply);
