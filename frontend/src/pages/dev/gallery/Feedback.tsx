import { LoadingIndicator } from "@/components/application/loading-indicator/loading-indicator";
import { Button } from "@/components/base/buttons/button";
import { Tooltip } from "@/components/base/tooltip/tooltip";
import { Block } from "../Block";

const placements = ["top", "right", "bottom", "left"] as const;

export function Feedback() {
  return (
    <>
      <Block title="Подсказка" note="Появляется при наведении и фокусе">
        <div className="flex flex-wrap items-center gap-3">
          {placements.map((placement) => (
            <Tooltip key={placement} title="Коротко о действии" placement={placement}>
              <Button color="secondary">{placement}</Button>
            </Tooltip>
          ))}
        </div>
      </Block>
      <Block title="Загрузка" note="Пустое состояние и сбои показаны в моке «Сбои и загрузка»">
        <div className="flex flex-wrap items-center gap-10">
          <LoadingIndicator type="line-simple" size="md" />
          <LoadingIndicator type="line-spinner" size="md" />
          <LoadingIndicator type="dot-circle" size="md" />
        </div>
      </Block>
      <Block title="Ещё нет в ките" note="Добавляются с первой задачей, где понадобятся">
        <p className="text-sm">Уведомление, диалог, прогресс. Скелета в Untitled UI нет</p>
      </Block>
    </>
  );
}
