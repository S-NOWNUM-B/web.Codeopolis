import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark";

// параметр адреса нужен, чтобы смотреть обе темы без смены настроек системы
export function resolveTheme(search: URLSearchParams, prefersDark: boolean): Theme {
  const requested = search.get("theme");
  if (requested === "light" || requested === "dark") return requested;
  return prefersDark ? "dark" : "light";
}

function watchClass(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["class"] });
  return () => observer.disconnect();
}

const appliedTheme = (): Theme =>
  document.documentElement.classList.contains("dark-mode") ? "dark" : "light";

// нужна тем, кто красит сам, а не через CSS: тему ставит RootLayout классом на <html>
export function useTheme(): Theme {
  return useSyncExternalStore(watchClass, appliedTheme);
}
