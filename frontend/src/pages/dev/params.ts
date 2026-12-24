// остальные параметры сохраняются, чтобы тема не сбрасывалась при переключении варианта
export function withParam(search: URLSearchParams, key: string, value: string) {
  const next = new URLSearchParams(search);
  next.set(key, value);
  return `?${next.toString()}`;
}
