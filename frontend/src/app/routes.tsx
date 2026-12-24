import type { RouteObject } from "react-router";
import { CityPage } from "@/pages/CityPage";
import { LandingPage } from "@/pages/LandingPage";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { RootLayout } from "./RootLayout";

// import() только внутри DEV-ветки: статический импорт затянул бы галерею в сборку
const devRoutes: RouteObject[] = import.meta.env.DEV
  ? [
      {
        path: "dev/gallery",
        lazy: async () => {
          const { DevGallery } = await import("@/pages/dev/DevGallery");
          return { Component: DevGallery };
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
