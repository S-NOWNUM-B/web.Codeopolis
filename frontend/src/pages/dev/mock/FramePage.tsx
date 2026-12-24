import type { ComponentType } from "react";
import { useParams } from "react-router";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { LandingMock } from "./LandingMock";
import { StatesMock } from "./StatesMock";

const frames: Record<string, ComponentType> = { landing: LandingMock, states: StatesMock };

export function FramePage() {
  const { slug = "" } = useParams();
  const Frame = frames[slug];
  return Frame ? <Frame /> : <NotFoundPage />;
}
