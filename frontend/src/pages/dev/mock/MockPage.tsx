import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { Switch } from "../Switch";
import { mocks, type Mock } from "./mocks";

const widths: Record<string, string> = {
  full: "w-full",
  "375": "w-[375px]",
  "768": "w-[768px]",
  "1440": "w-[1440px]",
};

export function MockPage() {
  const { slug } = useParams();
  const mock = mocks.find((item) => item.slug === slug);
  // key пересоздаёт кадр при переходе к другому моку
  return mock ? <Screen key={mock.slug} {...mock} /> : <NotFoundPage />;
}

function Screen({ slug, title, states }: Mock) {
  const [search] = useSearchParams();
  const width = search.get("width") ?? "full";
  const query = search.toString();
  // адрес кадра задаётся один раз: смена src перезагружала бы всё приложение в кадре
  const [initial] = useState(query);
  const frame = useRef<HTMLIFrameElement>(null);

  // новые параметры передаются роутеру кадра без перезагрузки
  const sync = useCallback(() => {
    const view = frame.current?.contentWindow as (Window & typeof globalThis) | null | undefined;
    if (!view || view.location.pathname !== `/dev/frame/${slug}`) return;
    view.history.replaceState(view.history.state, "", `?${query}`);
    view.dispatchEvent(new view.PopStateEvent("popstate", { state: view.history.state }));
  }, [query, slug]);
  useEffect(sync, [sync]);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-display-sm">{title}</h1>
      <Switch label="Состояние" param="state" fallback={states[0]?.[0] ?? ""} options={states} />
      <Switch
        label="Ширина"
        param="width"
        fallback="full"
        options={[
          ["full", "Вся"],
          ["375", "375"],
          ["768", "768"],
          ["1440", "1440"],
        ]}
      />
      {/* отдельный кадр нужен, чтобы точки перелома считались от выбранной ширины */}
      <div className="overflow-x-auto">
        <iframe
          title={`Мок: ${title}`}
          ref={frame}
          onLoad={sync}
          src={`/dev/frame/${slug}?${initial}`}
          className={`h-[calc(100dvh-14rem)] min-h-[36rem] border border-line ${widths[width] ?? widths.full}`}
        />
      </div>
    </div>
  );
}
