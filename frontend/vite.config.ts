import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";
import { apiProxy } from "./dev-proxy";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    tsconfigPaths: true,
  },
  // только dev-сервер: в сборке DevTools не нужен и не должен попадать в образ
  devtools: {
    apply: "serve",
  },
  server: {
    port: 5200,
    // соседние порты заняты другими проектами: тихий переезд на другой порт путает
    strictPort: true,
    proxy: {
      "/api": apiProxy("http://localhost:8090"),
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test-setup.ts"],
  },
  fmt: {
    // файлы Untitled UI держим как в источнике, чтобы их можно было сравнивать при обновлении
    ignorePatterns: ["src/styles/theme.css", "pnpm-lock.yaml"],
  },
  lint: {
    // список плагинов заменяет набор по умолчанию, поэтому перечислены и включённые без него
    plugins: ["eslint", "typescript", "unicorn", "oxc", "react"],
    rules: {
      "typescript/no-explicit-any": "error",
      // имена файлов и авторов приходят из чужих репозиториев и выводятся только как текст
      "react/no-danger": "error",
    },
    options: {
      typeAware: true,
      typeCheck: true,
    },
  },
});
