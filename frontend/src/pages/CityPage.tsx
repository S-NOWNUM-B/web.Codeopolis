import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo, useRef, useState } from "react";
import { useLocation, useParams } from "react-router";
import type { Built, Repository } from "@/api/analyses";
import { CityError, useCityConnection, type CityConnection } from "@/api/cities";
import { Button } from "@/components/base/buttons/button";
import { CityLegend, type LegendDistrict } from "@/components/city/city-legend";
import { CityState } from "@/components/city/city-states";
import { CityTooltip } from "@/components/city/city-tooltip";
import type { CityControls } from "@/components/city/scene/actions";
import { CityScene, type Hover } from "@/components/city/scene/city-scene";
import { Controls, useWheelMode } from "@/components/city/scene/controls";
import { districtSizes } from "@/components/city/scene/labels-in-view";
import { useNoPageZoom } from "@/components/city/scene/page-zoom";
import type { Loaded } from "@/city/scene/protocol";

function hasWebGL2() {
  try {
    const context = document.createElement("canvas").getContext("webgl2");
    // проверочный контекст отдаётся сразу: у браузера их ограниченное число
    context?.getExtension("WEBGL_lose_context")?.loseContext();
    return context !== null;
  } catch {
    // защита от слежки подменяет getContext, и он может бросить
    return false;
  }
}

const buildHref = ({ owner, name }: Repository) =>
  `/?repo=${encodeURIComponent(owner)}/${encodeURIComponent(name)}`;

export function CityPage() {
  const { owner = "", name = "" } = useParams();
  const [webgl] = useState(hasWebGL2);
  const repository = { owner, name };

  if (!webgl)
    return <CityState kind="no-webgl" buildHref={buildHref(repository)} onRetry={() => {}} />;
  // другой репозиторий начинает с чистого состояния: без старой подсказки и ссылок на пульт
  return <CityLoader key={`${owner}/${name}`} {...repository} />;
}

function CityLoader(repository: Repository) {
  const { owner, name } = repository;
  const connection = useCityConnection(owner, name);
  const { data, error, refetch } = useQuery({
    queryKey: ["city", owner.toLowerCase(), name.toLowerCase(), connection?.id],
    queryFn: () => connection!.load(),
    enabled: Boolean(connection),
    retry: false,
    // без сети запрос должен упасть сразу, а не ждать её в вечной загрузке
    networkMode: "always",
    // повторный запрос это пересчёт всего города: только по кнопке
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    staleTime: Infinity,
    gcTime: 0,
    // массивы сцены сравнивать по элементам незачем
    structuralSharing: false,
  });
  const state = (kind: Parameters<typeof CityState>[0]["kind"]) => (
    <CityState kind={kind} buildHref={buildHref(repository)} onRetry={() => void refetch()} />
  );

  if (error) return state(error instanceof CityError ? error.kind : "layout");
  if (!data || !connection) return state("loading");
  if (data.scene.houses === 0) return state("empty");
  return <City loaded={data} connection={connection} repository={repository} />;
}

const day = new Intl.DateTimeFormat("ru-RU", { dateStyle: "long" });

// без заголовка даты сервер её не назвал, а format от такой даты бросает
function dateOf(analyzedAt: string) {
  const time = Date.parse(analyzedAt);
  return Number.isNaN(time) ? "" : day.format(time);
}

function districtsOf(scene: Loaded["scene"]): LegendDistrict[] {
  const sizes = districtSizes(scene);
  return scene.plan.labels
    .map(({ district, text }) => ({ district, name: text, houses: sizes[district] ?? 0 }))
    .filter(({ houses }) => houses > 0)
    .toSorted((a, b) => b.houses - a.houses);
}

interface Props {
  loaded: Loaded;
  connection: CityConnection;
  repository: Repository;
}

function City({ loaded, connection, repository }: Props) {
  useNoPageZoom();
  const [wheel, setWheel] = useWheelMode();
  const controls = useRef<CityControls>(null);
  const [hover, setHover] = useState<Hover | null>(null);
  const onHover = useCallback((next: Hover | null) => setHover(next), []);
  const { state } = useLocation() as { state: Built | null };
  const { scene, branch, analyzedAt } = loaded;
  const districts = useMemo(() => districtsOf(scene), [scene]);
  const plot = hover ? scene.plan.plots[hover.plot] : undefined;
  const date = dateOf(analyzedAt);
  // запись истории переживает перезагрузку, а город к тому времени могли разобрать заново
  const stale = state?.stale && Date.parse(state.analyzedAt) === Date.parse(analyzedAt);

  return (
    <div className="flex h-dvh flex-col bg-page">
      <header className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b border-line px-4 py-2">
        <Button color="link-gray" href="/" className="font-display font-black">
          Codeopolis
        </Button>
        <h1 className="min-w-0 text-md font-semibold break-all">
          {loaded.name || `${repository.owner}/${repository.name}`}
        </h1>
        <p className="flex min-w-0 flex-wrap items-center gap-x-3 text-sm text-muted">
          {branch && <span className="break-all">{branch}</span>}
          {date && <span>{date}</span>}
          {stale && <span>по сохранённой копии: GitHub не отвечал</span>}
        </p>
        <Button color="secondary" href={buildHref(repository)} className="ml-auto">
          Обновить
        </Button>
      </header>
      {/* на узком экране пульт стоит под картой и не закрывает ни город, ни легенду */}
      <main className="relative flex min-h-0 flex-1 touch-pan-x touch-pan-y flex-col md:block">
        <div className="relative min-h-0 flex-1 overflow-hidden md:h-full">
          <CityScene
            // камера ставится по первому городу, новому соединению нужен новый холст
            key={connection.id}
            scene={scene}
            windows={connection.windows}
            wheel={wheel}
            controls={controls}
            onHover={onHover}
          />
          <CityLegend districts={districts} />
          {hover && plot && (
            <CityTooltip
              x={hover.x}
              y={hover.y}
              path={plot.path}
              value={scene.states.value[hover.plot] ?? 0}
              kind={plot.kind}
            />
          )}
        </div>
        <Controls controls={controls} wheel={wheel} onWheelChange={setWheel} />
      </main>
    </div>
  );
}
