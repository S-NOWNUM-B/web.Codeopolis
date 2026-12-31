export type Stage = "CHECKING" | "DOWNLOADING" | "RESOLVING" | "ANALYZING" | "SAVING";

export interface Progress {
  stage: Stage;
  done?: number;
  total?: number;
}

export interface Built {
  analyzedAt: string;
  // город отдан из сохранённой копии без сверки с GitHub
  stale: boolean;
}

export interface Repository {
  owner: string;
  name: string;
}

interface Problem {
  reason?: string;
  limit?: string;
}

const serverDown = "Сервер не отвечает, попробуйте позже";

const reasons: Record<string, string> = {
  INVALID_LINK: "Нужна полная ссылка на публичный репозиторий GitHub",
  NOT_FOUND: "Репозиторий не найден или закрыт",
  EMPTY: "В репозитории пока нет коммитов",
  NO_FILES: "В репозитории нет файлов, строить не из чего",
  TIMEOUT: "Не успели разобрать репозиторий, попробуйте ещё раз",
  UNAVAILABLE: "GitHub не отвечает, попробуйте позже",
  BUSY: "Сервер занят или ваш прошлый разбор ещё идёт, попробуйте через несколько минут",
  JOB_GONE: "Разбор прервался, отправьте ссылку ещё раз",
  INTERNAL: "Не получилось разобрать репозиторий, ошибка на нашей стороне",
};

const limits: Record<string, string> = {
  SIZE: "Репозиторий слишком большой",
  COMMITS: "Слишком много коммитов",
  FILES: "Слишком много файлов",
  DEPTH: "Слишком глубокие папки",
  EVENTS: "Слишком много изменений в истории",
  PATHS: "Слишком много разных путей в истории",
  PATHS_LENGTH: "Пути файлов в сумме слишком длинные",
  PATH_LENGTH: "Слишком длинный путь к файлу",
  AUTHORS: "Слишком много авторов",
  CITY_SIZE: "Город получается слишком большим",
};

function explain({ reason = "", limit = "" }: Problem): string {
  if (reason === "TOO_LARGE") return limits[limit] ?? "Репозиторий слишком большой";
  return reasons[reason] ?? serverDown;
}

const maxRepeats = 3;
const repeatPause = 2000;

// задание не принято
class Rejected extends Error {
  readonly reason?: string;

  constructor(problem: Problem) {
    super(explain(problem));
    this.reason = problem.reason;
  }
}

// итог неизвестен: поток закрыт окончательно или задание пропало
class Lost extends Error {}

async function submit(url: string, signal: AbortSignal): Promise<Repository> {
  const response = await fetch("/api/analyses", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
    signal,
  }).catch(() => {
    throw new Rejected({});
  });

  // отказать по частоте может и чужой прокси перед нашим, с телом не в нашем виде
  if (response.status === 429) throw new Rejected({ reason: "BUSY" });
  // прокси на упавший сервер отвечает не JSON
  if (!response.ok) throw new Rejected((await response.json().catch(() => ({}))) as Problem);
  return (await response.json()) as Repository;
}

function follow(
  { owner, name }: Repository,
  onProgress: (progress: Progress) => void,
  signal: AbortSignal,
): Promise<Built> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const source = new EventSource(
      `/api/analyses/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/events`,
    );
    // без close браузер подключился бы к завершённому потоку снова
    const finish = () => {
      source.close();
      signal.removeEventListener("abort", abort);
    };
    const abort = () => {
      finish();
      reject(signal.reason as Error);
    };
    const data = <T>(event: Event) => JSON.parse((event as MessageEvent<string>).data) as T;

    signal.addEventListener("abort", abort);
    source.addEventListener("progress", (event) => onProgress(data<Progress>(event)));
    source.addEventListener("done", (event) => {
      finish();
      resolve(data<Built>(event));
    });
    source.addEventListener("failed", (event) => {
      finish();
      const problem = data<Problem>(event);
      const Failure = problem.reason === "JOB_GONE" ? Lost : Error;
      reject(new Failure(explain(problem)));
    });
    source.addEventListener("error", () => {
      // пока состояние не CLOSED, браузер переподключается сам
      if (source.readyState !== EventSource.CLOSED) return;
      finish();
      reject(new Lost(serverDown));
    });
  });
}

function pause(signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const abort = () => {
      clearTimeout(timer);
      reject(signal.reason as Error);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, repeatPause);
    signal.addEventListener("abort", abort, { once: true });
  });
}

// сообщение ошибки показывается пользователю как есть
export async function analyzeRepository(
  url: string,
  onProgress: (progress?: Progress) => void,
  signal: AbortSignal,
): Promise<Built & Repository> {
  // повторная отправка безопасна: сервер присоединяет к идущему заданию или отдаёт город из кэша
  for (let repeats = 0; ; repeats++) {
    try {
      const { owner, name } = await submit(url, signal);
      return { ...(await follow({ owner, name }, onProgress, signal)), owner, name };
    } catch (error) {
      // после потери отказ в приёме обычно значит, что сервер ещё не поднялся
      const restarting =
        repeats > 0 && error instanceof Rejected && error.reason !== "INVALID_LINK";
      if (repeats === maxRepeats || !(error instanceof Lost || restarting)) throw error;
      // потерянное задание начнётся заново, прежние этап и числа уже неверны
      onProgress(undefined);
      await pause(signal);
    }
  }
}
