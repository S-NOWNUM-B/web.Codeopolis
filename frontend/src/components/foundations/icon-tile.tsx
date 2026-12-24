// Своё, потому что: в бесплатном Untitled UI нет плитки под отдельно стоящую иконку
import type { FC } from "react";
import { cx } from "@/utils/cx";

interface Props {
  icon: FC<{ className?: string }>;
  className?: string;
}

// украшение: смысл несёт подпись рядом, поэтому скрыта от читалок
export function IconTile({ icon: Icon, className }: Props) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "flex size-12 shrink-0 items-center justify-center rounded-control bg-accent text-on-brand shadow-raised-accent",
        className,
      )}
    >
      <Icon className="size-6" />
    </span>
  );
}
