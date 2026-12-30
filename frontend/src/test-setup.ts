import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vite-plus/test";

// в jsdom нет matchMedia, а тема читает системную настройку
vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query }));

afterEach(() => {
  // тесты в окружении node обходятся без документа
  if (typeof document === "undefined") return;
  cleanup();
  document.documentElement.classList.remove("dark-mode");
});
