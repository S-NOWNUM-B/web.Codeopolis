import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { Switch } from "../Switch";

const widths: Record<string, string> = {
  full: "w-full",
  "375": "w-[375px]",
  "768": "w-[768px]",
  "1440": "w-[1440px]",
};

export function MockPage() {
  const [search] = useSearchParams();
  const width = search.get("width") ?? "full";
  const query = search.toString();
  // адрес кадра задаётся один раз: смена src перезагружала бы всё приложение в кадре
  const [initial] = useState(query);
  const frame = useRef<HTMLIFrameElement>(null);

  // новые параметры передаются роутеру кадра без перезагрузки
  const sync = useCallback(() => {
    const view = frame.current?.contentWindow as (Window & typeof globalThis) | null | undefined;
    if (!view || view.location.pathname !== "/dev/frame/landing") return;
    view.history.replaceState(view.history.state, "", `?${query}`);
    view.dispatchEvent(new view.PopStateEvent("popstate", { state: view.history.state }));
  }, [query]);
  useEffect(sync, [sync]);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-display-sm">Главный экран</h1>
      <Switch
        label="Состояние"
        param="state"
        fallback="empty"
        options={[
          ["empty", "Пусто"],
          ["filled", "Введено"],
          ["loading", "Загрузка"],
          ["error", "Ошибка"],
        ]}
      />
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
          title="Мок главного экрана"
          ref={frame}
          onLoad={sync}
          src={`/dev/frame/landing?${initial}`}
          className={`h-[calc(100dvh-14rem)] min-h-[36rem] border border-line ${widths[width] ?? widths.full}`}
        />
      </div>
    </div>
  );
}
