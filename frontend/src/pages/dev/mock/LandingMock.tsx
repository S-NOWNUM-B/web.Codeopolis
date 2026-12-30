import { useSearchParams } from "react-router";
import { LandingView } from "@/components/landing-view";
import { devMarker } from "../marker";

const link = "https://github.com/owner/repository";

const results: Record<string, string> = {
  done: "Город построен",
  stale: "Город построен по сохранённой копии: GitHub не отвечает",
};

export function LandingMock() {
  const [search] = useSearchParams();
  const state = search.get("state") ?? "empty";

  return (
    <div data-dev-gallery={devMarker}>
      {/* мок ничего не отправляет: состояние задаёт переключатель */}
      <LandingView
        link={state === "empty" ? "" : state === "error" ? "github" : link}
        onLinkChange={() => {}}
        onSubmit={() => {}}
        isLoading={state === "loading"}
        progress={{ stage: "DOWNLOADING", done: 1200, total: 4800 }}
        result={results[state]}
        error={
          state === "error" ? "Нужна полная ссылка на публичный репозиторий GitHub" : undefined
        }
      />
    </div>
  );
}
