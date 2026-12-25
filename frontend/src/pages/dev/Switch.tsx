import { useSearchParams } from "react-router";
import { Button } from "@/components/base/buttons/button";
import { withParam } from "./params";

interface Props {
  label: string;
  param: string;
  options: ReadonlyArray<readonly [value: string, label: string]>;
  fallback: string;
  // в боковой панели подпись стоит над кнопками равной ширины
  stacked?: boolean;
}

export function Switch({ label, param, options, fallback, stacked }: Props) {
  const [search] = useSearchParams();
  const current = search.get(param) ?? fallback;

  return (
    <nav
      aria-label={label}
      className={stacked ? "grid grid-cols-2 gap-2" : "flex flex-wrap items-center gap-2"}
    >
      {/* общая ширина подписей ставит первые кнопки всех рядов на одну линию */}
      <span
        className={
          stacked
            ? "col-span-2 px-3.5 text-sm font-semibold text-muted"
            : "w-full shrink-0 text-sm text-muted sm:w-24"
        }
      >
        {label}
      </span>
      {options.map(([value, text]) => (
        <Button
          key={value}
          size="xs"
          color={value === current ? "primary" : "secondary"}
          aria-current={value === current ? "true" : undefined}
          href={withParam(search, param, value)}
        >
          {text}
        </Button>
      ))}
    </nav>
  );
}
