import type { RouteObject } from "react-router";
import { CrashPage } from "@/pages/CrashPage";
import { LoadingIndicator } from "@/components/application/loading-indicator/loading-indicator";
import { LandingPage } from "@/pages/LandingPage";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { RootLayout, useThemeClass } from "./RootLayout";

// import() только внутри DEV-ветки: статический импорт затянул бы галерею в сборку
const devRoutes: RouteObject[] = import.meta.env.DEV
  ? [
      {
        path: "dev",
        lazy: async () => {
          const { DevLayout } = await import("@/pages/dev/DevLayout");
          return { Component: DevLayout };
        },
        children: [
          {
            path: "gallery/:section?",
            lazy: async () => {
              const { GalleryPage } = await import("@/pages/dev/GalleryPage");
              return { Component: GalleryPage };
            },
          },
          {
            path: "mock/:slug",
            lazy: async () => {
              const { MockPage } = await import("@/pages/dev/mock/MockPage");
              return { Component: MockPage };
            },
          },
        ],
      },
      {
        // без боковой панели: замеру нужен холст во всё окно
        path: "dev/measure",
        lazy: async () => {
          const { MeasurePage } = await import("@/pages/dev/measure/MeasurePage");
          return { Component: MeasurePage };
        },
      },
      {
        // без боковой панели: этот адрес показывается внутри кадра мока
        path: "dev/frame/:slug",
        lazy: async () => {
          const { FramePage } = await import("@/pages/dev/mock/FramePage");
          return { Component: FramePage };
        },
      },
    ]
  : [];

// прямой заход на ленивый маршрут: пока качается его кусок, корень ещё не отрисован
function Waiting() {
  useThemeClass();
  return (
    <div role="status" aria-label="Загрузка" className="grid min-h-dvh content-center">
      <LoadingIndicator size="lg" />
    </div>
  );
}

export const routes: RouteObject[] = [
  {
    Component: RootLayout,
    HydrateFallback: Waiting,
    children: [
      {
        // граница внутри корня: у экрана сбоя остаются тема и переходы без перезагрузки
        ErrorBoundary: CrashPage,
        children: [
          { index: true, Component: LandingPage },
          {
            path: "app/:owner/:name",
            // только по требованию: three не должен попасть в кусок главной
            lazy: async () => {
              const { CityPage } = await import("@/pages/CityPage");
              return { Component: CityPage };
            },
          },
          ...devRoutes,
          { path: "*", Component: NotFoundPage },
        ],
      },
    ],
  },
];
