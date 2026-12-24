// Своё, потому что: в бесплатном Untitled UI нет карточки, а объёмная панель нужна нескольким экранам
import type { ComponentProps } from "react";
import { cx } from "@/utils/cx";

export function Card({ className, ...props }: ComponentProps<"section">) {
  return (
    <section
      {...props}
      className={cx(
        "flex flex-col gap-4 rounded-panel border-2 border-edge bg-card p-6 shadow-raised",
        className,
      )}
    />
  );
}
