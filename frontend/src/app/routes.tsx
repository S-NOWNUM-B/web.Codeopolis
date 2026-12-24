import type { RouteObject } from "react-router";
import { CityPage } from "@/pages/CityPage";
import { LandingPage } from "@/pages/LandingPage";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { RootLayout } from "./RootLayout";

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
            path: "mock/landing",
            lazy: async () => {
              const { MockPage } = await import("@/pages/dev/mock/MockPage");
              return { Component: MockPage };
            },
          },
        ],
      },
      {
        // без боковой панели: этот адрес показывается внутри кадра мока
        path: "dev/frame/landing",
        lazy: async () => {
          const { LandingMock } = await import("@/pages/dev/mock/LandingMock");
          return { Component: LandingMock };
        },
      },
    ]
  : [];

export const routes: RouteObject[] = [
  {
    Component: RootLayout,
    // пустая заглушка на время загрузки ленивого маршрута при прямом заходе
    HydrateFallback: () => null,
    children: [
      { index: true, Component: LandingPage },
      { path: "app", Component: CityPage },
      ...devRoutes,
      { path: "*", Component: NotFoundPage },
    ],
  },
];
