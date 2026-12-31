import { useLayoutEffect } from "react";
import { RouterProvider as AriaRouterProvider } from "react-aria-components";
import { Outlet, useHref, useNavigate, useSearchParams, type NavigateOptions } from "react-router";
import { resolveTheme } from "./theme";

declare module "react-aria-components" {
  interface RouterConfig {
    routerOptions: NavigateOptions;
  }
}

export function useThemeClass() {
  const [search] = useSearchParams();

  // до отрисовки, чтобы тёмная тема не мигала светлой
  useLayoutEffect(() => {
    const system = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = resolveTheme(search, system.matches) === "dark";
      const root = document.documentElement;
      if (root.classList.contains("dark-mode") === dark) return;
      // с переходами кнопки и другие элементы доезжали бы позже остальных поверхностей
      root.classList.add("theme-switching");
      root.classList.toggle("dark-mode", dark);
      // стили пересчитываются сразу: новые цвета применяются, пока переходы выключены
      window.getComputedStyle(root).getPropertyValue("color");
      setTimeout(() => root.classList.remove("theme-switching"), 1);
    };
    apply();
    system.addEventListener("change", apply);
    return () => system.removeEventListener("change", apply);
  }, [search]);
}

export function RootLayout() {
  const navigate = useNavigate();
  useThemeClass();

  // без этого ссылки Untitled UI перезагружают страницу целиком
  return (
    <AriaRouterProvider navigate={(to, options) => void navigate(to, options)} useHref={useHref}>
      <Outlet />
    </AriaRouterProvider>
  );
}
