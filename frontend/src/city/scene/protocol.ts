// сообщения между страницей и воркером города
import type { City } from "../history";
import type { SceneData } from "./build";
import type { Windows } from "./sink";

export type Failure = "not-found" | "busy" | "network" | "layout";

export type Request =
  | { type: "load"; url: string }
  | { type: "build"; city: City; name: string }
  | { type: "windows"; cell: number };

export interface Loaded {
  scene: SceneData;
  name: string;
  branch: string;
  analyzedAt: string;
  ms: number;
}

export type Reply =
  | { type: "ready" }
  | ({ type: "scene" } & Loaded)
  | { type: "windows"; cell: number; windows: Windows }
  | { type: "failed"; kind: Failure; cell?: number };
