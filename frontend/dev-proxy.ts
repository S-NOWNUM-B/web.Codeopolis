import type { ProxyOptions } from "vite-plus";

// прокси только для разработки: в сборке ту же роль играет nginx
export function apiProxy(target: string): ProxyOptions {
  return {
    target,
    configure: (proxy) => {
      // при обрыве источника pipe не закрывает получателя: браузер ждал бы событий вечно
      proxy.on("proxyRes", (incoming, _, outgoing) => {
        incoming.on("close", () => {
          if (!incoming.complete) outgoing.destroy();
        });
      });
    },
  };
}
