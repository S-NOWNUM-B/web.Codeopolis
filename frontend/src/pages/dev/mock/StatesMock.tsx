import { AlertTriangle, GitCommit, SearchLg, Server01 } from "@untitledui/icons";
import type { ComponentType, ReactNode } from "react";
import { useSearchParams } from "react-router";
import { LoadingIndicator } from "@/components/application/loading-indicator/loading-indicator";
import { Button } from "@/components/base/buttons/button";
import { IconTile } from "@/components/foundations/icon-tile";
import { StatusScreen } from "@/components/status-screen";
import { CrashPage } from "@/pages/CrashPage";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { devMarker } from "../marker";

interface Failure {
  art: ReactNode;
  title: string;
  text: string;
  action: string;
  second?: string;
}

const failures: Record<string, Failure> = {
  repo: {
    art: <IconTile icon={SearchLg} />,
    title: "Репозиторий не найден",
    text: "Проверьте ссылку. Закрытые репозитории пока не читаются",
    action: "Изменить ссылку",
  },
  large: {
    art: <IconTile icon={AlertTriangle} />,
    title: "Город слишком большой",
    text: "В этом репозитории больше файлов, чем мы пока умеем построить",
    action: "Выбрать другой",
  },
  server: {
    art: <IconTile icon={Server01} />,
    title: "Сервер не отвечает",
    text: "Ссылка сохранена. Попробуйте ещё раз через минуту",
    action: "Повторить",
    second: "На главную",
  },
  empty: {
    art: <IconTile icon={GitCommit} />,
    title: "Строить пока не из чего",
    text: "В репозитории нет ни одного коммита",
    action: "Выбрать другой",
  },
};

// эти экраны уже в приложении, мок показывает их же
const ready: Record<string, ComponentType> = { missing: NotFoundPage, crash: CrashPage };

export function StatesMock() {
  const [search] = useSearchParams();
  const state = search.get("state") ?? "missing";
  const Ready = ready[state];
  const failure = failures[state];

  return (
    <div data-dev-gallery={devMarker}>
      {Ready && <Ready />}
      {failure && (
        <StatusScreen art={failure.art} title={failure.title} text={failure.text}>
          {/* мок никуда не ведёт: кнопки показывают вид */}
          {failure.second && <Button color="secondary">{failure.second}</Button>}
          <Button>{failure.action}</Button>
        </StatusScreen>
      )}
      {state === "loading" && (
        <main className="grid min-h-dvh content-center">
          <LoadingIndicator size="lg" label="Читаем историю" />
        </main>
      )}
    </div>
  );
}
