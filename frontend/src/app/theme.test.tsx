import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { App } from "./App";
import { routes } from "./routes";
import { useTheme } from "./theme";

// настройка системы, которую тест меняет на уже открытой странице
function systemTheme(dark: boolean) {
  const media = Object.assign(new EventTarget(), { matches: dark });
  vi.stubGlobal("matchMedia", () => media);
  return (next: boolean) => {
    media.matches = next;
    act(() => {
      media.dispatchEvent(new Event("change"));
    });
  };
}

async function open(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<App router={router} />);
  await screen.findByRole("heading", { level: 1 });
  return router;
}

const marked = (name: string) => document.documentElement.classList.contains(name);

describe("тема приложения", () => {
  it("смена темы системы на открытой странице меняет класс", async () => {
    const setSystem = systemTheme(false);
    await open("/");
    expect(marked("dark-mode")).toBe(false);

    setSystem(true);
    expect(marked("dark-mode")).toBe(true);

    setSystem(false);
    expect(marked("dark-mode")).toBe(false);
  });

  it("?theme= главнее системы", async () => {
    const setSystem = systemTheme(false);
    const router = await open("/");
    // параметр появляется уже после подписки: следить надо с новым адресом, а не с первым
    await act(() => router.navigate("/?theme=light"));

    setSystem(true);

    expect(marked("dark-mode")).toBe(false);
  });

  it("на время переключения выключает переходы, чтобы всё менялось разом", async () => {
    const setSystem = systemTheme(false);
    await open("/");

    setSystem(true);

    expect(marked("theme-switching")).toBe(true);
    await waitFor(() => expect(marked("theme-switching")).toBe(false));
  });

  it("useTheme отдаёт новую тему после смены класса", async () => {
    const { result } = renderHook(() => useTheme());
    expect(result.current).toBe("light");

    document.documentElement.classList.add("dark-mode");
    await waitFor(() => expect(result.current).toBe("dark"));

    document.documentElement.classList.remove("dark-mode");
    await waitFor(() => expect(result.current).toBe("light"));
  });
});
