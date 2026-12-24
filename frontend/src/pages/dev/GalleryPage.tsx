import { useCallback, useState } from "react";
import { useParams } from "react-router";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { sections, type Section } from "./sections";

function Page({ title, Component }: Section) {
  const [blocks, setBlocks] = useState<Array<{ id: string; title: string }>>([]);

  // оглавление берётся из отрисованных разделов, отдельный список не расходится с содержимым
  const collect = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const found = node.querySelectorAll<HTMLElement>("section[data-title]");
    setBlocks([...found].map(({ id, dataset }) => ({ id, title: dataset.title ?? id })));
  }, []);

  return (
    <div className="max-w-4xl">
      <h1 className="mb-4 text-display-sm">{title}</h1>
      <nav
        aria-label="Разделы страницы"
        className="sticky top-0 z-10 mb-8 flex gap-5 overflow-x-auto border-b border-line bg-page py-3 text-sm"
      >
        {blocks.map((block) => (
          <a
            key={block.id}
            href={`#${block.id}`}
            className="shrink-0 font-semibold text-muted outline-brand hover:text-ink"
          >
            {block.title}
          </a>
        ))}
      </nav>
      <div ref={collect}>
        <Component />
      </div>
    </div>
  );
}

export function GalleryPage() {
  const { section = "foundations" } = useParams();
  const found = sections.find(({ slug }) => slug === section);
  if (!found) return <NotFoundPage />;

  // key пересобирает оглавление при смене категории
  return <Page key={found.slug} {...found} />;
}
