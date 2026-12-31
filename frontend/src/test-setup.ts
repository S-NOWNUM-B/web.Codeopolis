import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vite-plus/test";

// в jsdom нет matchMedia, а тема читает системную настройку и следит за ней
vi.stubGlobal("matchMedia", (query: string) => ({
  matches: false,
  media: query,
  addEventListener: () => {},
  removeEventListener: () => {},
}));

afterEach(() => {
  // тесты в окружении node обходятся без документа
  if (typeof document === "undefined") return;
  cleanup();
  document.documentElement.classList.remove("dark-mode");
});
