import type { ReactNode } from "react";
import { Outlet, useLocation, useSearchParams } from "react-router";
import { Button } from "@/components/base/buttons/button";
import { devMarker } from "./marker";
import { mocks } from "./mock/mocks";
import { sections } from "./sections";
import { Switch } from "./Switch";

function Group({ title, children }: { title: string; children: ReactNode }) {
  // на узком экране пункты идут одной прокручиваемой строкой и не занимают пол-экрана
  return (
    <div className="flex gap-1 overflow-x-auto pb-1.5 md:flex-col md:overflow-visible md:pb-0">
      {/* отступ заголовка равен отступу текста в кнопке, чтобы левый край был один */}
      <span className="hidden px-3.5 text-sm font-semibold text-muted md:block">{title}</span>
      {children}
    </div>
  );
}

export function DevLayout() {
  const [search] = useSearchParams();
  const { pathname } = useLocation();
  const theme = search.get("theme");
  const keep = theme ? `?theme=${theme}` : "";

  const link = (to: string, title: string) => {
    const active = pathname === to;
    return (
      <Button
        key={to}
        size="sm"
        color="tertiary"
        aria-current={active ? "page" : undefined}
        // прозрачная грань держит текст неактивных пунктов на той же линии, что у активного
        className={
          active
            ? "shrink-0 justify-start border-2 border-edge bg-card text-ink"
            : "shrink-0 justify-start border-2 border-transparent"
        }
        href={`${to}${keep}`}
      >
        {title}
      </Button>
    );
  };

  return (
    <div data-dev-gallery={devMarker} className="flex min-h-dvh flex-col md:flex-row">
      <aside className="flex min-w-0 shrink-0 flex-col gap-3 border-b border-line p-4 md:sticky md:top-0 md:h-dvh md:w-52 md:gap-6 md:overflow-y-auto md:border-r md:border-b-0">
        <Group title="Компоненты">
          {sections.map(({ slug, title }) => link(`/dev/gallery/${slug}`, title))}
        </Group>
        <Group title="Моки экранов">
          {mocks.map(({ slug, title }) => link(`/dev/mock/${slug}`, title))}
        </Group>
        <Switch
          stacked
          label="Тема"
          param="theme"
          fallback=""
          options={[
            ["light", "Светлая"],
            ["dark", "Тёмная"],
          ]}
        />
      </aside>
      <main className="min-w-0 flex-1 p-6 md:p-10">
        <Outlet />
      </main>
    </div>
  );
}
