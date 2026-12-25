import { useParams } from "react-router";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { sections, type Section } from "./sections";

// заголовок раздела слева, содержимое занимает остальную ширину
function Page({ title, Component }: Section) {
  return (
    <>
      <h1 className="mb-8 text-display-sm">{title}</h1>
      <div className="lg:[&>section]:grid lg:[&>section]:grid-cols-[14rem_minmax(0,1fr)] lg:[&>section]:items-start lg:[&>section]:gap-x-10 lg:[&>section>*:not(:first-child)]:col-start-2 lg:[&>section>:first-child]:row-span-2">
        <Component />
      </div>
    </>
  );
}

export function GalleryPage() {
  const { section = "foundations" } = useParams();
  const found = sections.find(({ slug }) => slug === section);
  if (!found) return <NotFoundPage />;

  return <Page key={found.slug} {...found} />;
}
