import type { ComponentType } from "react";
import { Actions } from "./gallery/Actions";
import { City } from "./gallery/City";
import { Display } from "./gallery/Display";
import { Feedback } from "./gallery/Feedback";
import { Foundations } from "./gallery/Foundations";
import { Inputs } from "./gallery/Inputs";

export interface Section {
  slug: string;
  title: string;
  Component: ComponentType;
}

export const sections: Section[] = [
  { slug: "foundations", title: "Основы", Component: Foundations },
  { slug: "actions", title: "Действия", Component: Actions },
  { slug: "inputs", title: "Ввод", Component: Inputs },
  { slug: "display", title: "Отображение", Component: Display },
  { slug: "feedback", title: "Отклик", Component: Feedback },
  { slug: "city", title: "Город", Component: City },
];

export const mocks = [{ slug: "landing", title: "Главный экран" }];
