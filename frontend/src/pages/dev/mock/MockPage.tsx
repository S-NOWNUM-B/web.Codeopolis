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

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-display-sm">Главный экран</h1>
      <Switch
        label="Вариант"
        param="variant"
        fallback="street"
        options={[
          ["street", "Город снизу"],
          ["split", "Две колонки"],
        ]}
      />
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
          src={`/dev/frame/landing?${search.toString()}`}
          className={`h-[calc(100dvh-17rem)] min-h-[36rem] border border-line ${widths[width] ?? widths.full}`}
        />
      </div>
    </div>
  );
}
