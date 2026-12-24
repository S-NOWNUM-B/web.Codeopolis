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
      <Block title="Ещё нет в ките" note="Добавляются с первой задачей, где понадобятся">
        <p className="text-sm">Уведомление, диалог, прогресс, пустое состояние.</p>
      </Block>
    </>
  );
}
