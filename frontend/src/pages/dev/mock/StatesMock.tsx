import { AlertTriangle, GitCommit, SearchLg, Server01 } from "@untitledui/icons";
import type { ReactNode } from "react";
import { useSearchParams } from "react-router";
import { EmptyState } from "@/components/application/empty-state/empty-state";
import { LoadingIndicator } from "@/components/application/loading-indicator/loading-indicator";
import { Button } from "@/components/base/buttons/button";
import { IconTile } from "@/components/foundations/icon-tile";
import { CitySketch } from "../city-sketch";
import { devMarker } from "../marker";

interface Failure {
  art: ReactNode;
  title: string;
  text: string;
  action: string;
  second?: string;
}

const failures: Record<string, Failure> = {
  missing: {
    // пустой участок из эскиза города: на этом месте ничего не построено
    art: (
      <div className="w-32">
        <CitySketch
          label="Пустой участок"
          houses={[{ column: 0, row: 0, floors: 1, state: "removed" }]}
        />
      </div>
    ),
    title: "Здесь пустой участок",
    text: "Такой страницы нет. Возможно, ссылка устарела",
    action: "На главную",
  },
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
  crash: {
    art: <IconTile icon={AlertTriangle} />,
    title: "Что-то сломалось",
    text: "Ошибка на нашей стороне. Перезагрузка обычно помогает",
    action: "Перезагрузить",
    second: "На главную",
  },
  empty: {
    art: <IconTile icon={GitCommit} />,
    title: "Строить пока не из чего",
    text: "В репозитории нет ни одного коммита",
    action: "Выбрать другой",
  },
};

export function StatesMock() {
  const [search] = useSearchParams();
  const failure = failures[search.get("state") ?? "missing"];

  return (
    <main data-dev-gallery={devMarker} className="grid min-h-dvh content-center px-6 py-8">
      {failure ? (
        <EmptyState size="lg">
          <EmptyState.Header>{failure.art}</EmptyState.Header>
          <EmptyState.Content>
            <EmptyState.Title>{failure.title}</EmptyState.Title>
            <EmptyState.Description>{failure.text}</EmptyState.Description>
          </EmptyState.Content>
          {/* мок никуда не ведёт: кнопки показывают вид */}
          <EmptyState.Footer>
            {failure.second && <Button color="secondary">{failure.second}</Button>}
            <Button>{failure.action}</Button>
          </EmptyState.Footer>
        </EmptyState>
      ) : (
        <LoadingIndicator size="lg" label="Читаем историю" />
      )}
    </main>
  );
}
