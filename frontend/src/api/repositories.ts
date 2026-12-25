export interface Repository {
  branch: string;
  commits: number;
}

const serverDown = "Сервер не отвечает, попробуйте позже";

const reasons: Record<string, string> = {
  INVALID_LINK: "Нужна полная ссылка на публичный репозиторий GitHub",
  NOT_FOUND: "Репозиторий не найден или закрыт",
  EMPTY: "В репозитории пока нет коммитов",
  TIMEOUT: "Не успели скачать репозиторий, попробуйте ещё раз",
  UNAVAILABLE: "GitHub не отвечает, попробуйте позже",
  BUSY: "Сервер занят, попробуйте через минуту",
};

const limits: Record<string, string> = {
  SIZE: "Репозиторий слишком большой",
  COMMITS: "Слишком много коммитов",
  FILES: "Слишком много файлов",
  DEPTH: "Слишком глубокие папки",
};

interface Problem {
  reason?: string;
  limit?: string;
}

function explain({ reason = "", limit = "" }: Problem): string {
  if (reason === "TOO_LARGE") return limits[limit] ?? "Репозиторий слишком большой";
  return reasons[reason] ?? serverDown;
}

// сообщение ошибки показывается пользователю как есть
export async function checkRepository(url: string): Promise<Repository> {
  const response = await fetch("/api/repositories/check", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  }).catch(() => {
    throw new Error(serverDown);
  });

  if (response.ok) return (await response.json()) as Repository;
  // по частоте запросов отказывает прокси, и причины в его ответе нет
  if (response.status === 429) throw new Error(explain({ reason: "BUSY" }));
  // прокси на упавший сервер отвечает не JSON
  const problem = (await response.json().catch(() => ({}))) as Problem;
  throw new Error(explain(problem));
}
