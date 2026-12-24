export type Theme = "light" | "dark";

// параметр адреса нужен, чтобы смотреть обе темы без смены настроек системы
export function resolveTheme(search: URLSearchParams, prefersDark: boolean): Theme {
  const requested = search.get("theme");
  if (requested === "light" || requested === "dark") return requested;
  return prefersDark ? "dark" : "light";
}
