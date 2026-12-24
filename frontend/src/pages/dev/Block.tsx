import type { ReactNode } from "react";

interface Props {
  title: string;
  note?: string;
  children: ReactNode;
}

// разделы делят линия и отступы: рамки и объём оставлены только нажимаемому
export function Block({ title, note, children }: Props) {
  return (
    <section className="flex flex-col gap-4 border-t border-line py-8 first:border-t-0 first:pt-0">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg">{title}</h2>
        {note && <p className="text-sm text-muted">{note}</p>}
      </div>
      {children}
    </section>
  );
}
