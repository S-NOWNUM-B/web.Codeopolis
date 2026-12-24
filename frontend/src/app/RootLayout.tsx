import { useLayoutEffect } from "react";
import { RouterProvider as AriaRouterProvider } from "react-aria-components";
import { Outlet, useHref, useNavigate, useSearchParams, type NavigateOptions } from "react-router";
import { resolveTheme } from "./theme";

declare module "react-aria-components" {
  interface RouterConfig {
    routerOptions: NavigateOptions;
  }
}

export function RootLayout() {
  const navigate = useNavigate();
  const [search] = useSearchParams();

  // до отрисовки, чтобы тёмная тема не мигала светлой
  useLayoutEffect(() => {
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const theme = resolveTheme(search, prefersDark);
    document.documentElement.classList.toggle("dark-mode", theme === "dark");
  }, [search]);

  // без этого ссылки Untitled UI перезагружают страницу целиком
  return (
    <AriaRouterProvider navigate={(to, options) => void navigate(to, options)} useHref={useHref}>
      <Outlet />
    </AriaRouterProvider>
  );
}
