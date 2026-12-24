import { useParams } from "react-router";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { sections } from "./sections";

export function GalleryPage() {
  const { section = "foundations" } = useParams();
  const found = sections.find(({ slug }) => slug === section);
  if (!found) return <NotFoundPage />;

  const { title, Component } = found;
  return (
    <div className="max-w-3xl">
      <h1 className="mb-8 text-display-sm">{title}</h1>
      <Component />
    </div>
  );
}
