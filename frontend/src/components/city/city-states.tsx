import { AlertTriangle, Building02, Clock, CubeOutline, Server01 } from "@untitledui/icons";
import type { FC } from "react";
import { LoadingIndicator } from "@/components/application/loading-indicator/loading-indicator";
import { Button } from "@/components/base/buttons/button";
import { IconTile } from "@/components/foundations/icon-tile";
import { StatusScreen } from "@/components/status-screen";
import type { Failure } from "@/city/scene/protocol";

export type CityStateKind = Failure | "loading" | "empty" | "no-webgl";

type Action = "build" | "retry" | "home";

const screens: Record<
  Exclude<CityStateKind, "loading">,
  [icon: FC<{ className?: string }>, title: string, text: string, action: Action]
> = {
  "not-found": [
    Building02,
    "Этого города ещё нет",
    "Репозиторий не разбирался или город уже вытеснен",
    "build",
  ],
  busy: [Clock, "Сервер занят", "Слишком много запросов, попробуйте через минуту", "retry"],
  network: [Server01, "Город не загрузился", "Проверьте сеть: сервер не отвечает", "retry"],
  layout: [AlertTriangle, "Город не разложился", "Это ошибка на нашей стороне", "home"],
  empty: [Building02, "В городе пусто", "Все файлы репозитория удалены, строить нечего", "home"],
  "no-webgl": [
    CubeOutline,
    "Браузер без 3D",
    "Для города нужен WebGL 2, включите его или откройте другой браузер",
    "home",
  ],
};

interface Props {
  kind: CityStateKind;
  // главная с заполненной ссылкой на этот репозиторий
  buildHref: string;
  onRetry: () => void;
}

// всё, что видно вместо города
export function CityState({ kind, buildHref, onRetry }: Props) {
  if (kind === "loading")
    return (
      <main className="grid min-h-dvh content-center">
        <div role="status">
          <LoadingIndicator size="lg" label="Строим город" />
        </div>
      </main>
    );

  const [icon, title, text, action] = screens[kind];
  return (
    <StatusScreen art={<IconTile icon={icon} />} title={title} text={text}>
      {action === "build" && <Button href={buildHref}>Построить</Button>}
      {action === "retry" && <Button onPress={onRetry}>Повторить</Button>}
      {action === "home" && <Button href="/">На главную</Button>}
    </StatusScreen>
  );
}
