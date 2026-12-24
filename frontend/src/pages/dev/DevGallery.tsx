import {
  AlertTriangle,
  Building07,
  GitBranch01,
  GitCommit,
  Link01,
  SearchLg,
} from "@untitledui/icons";
import type { ReactNode } from "react";
import { Badge, BadgeWithDot } from "@/components/base/badges/badges";
import { Button } from "@/components/base/buttons/button";
import { Card } from "@/components/base/card/card";
import { Input } from "@/components/base/input/input";
import { IconTile } from "@/components/foundations/icon-tile";

// строки перечислены целиком: Tailwind не видит классы, собранные из частей
const swatches = [
  ["Фон", "bg-page"],
  ["Карточка", "bg-card"],
  ["Углубление", "bg-sunken"],
  ["Текст", "bg-ink"],
  ["Приглушённый текст", "bg-muted"],
  ["Линия", "bg-line"],
  ["Акцент", "bg-accent"],
  ["Текст на акценте", "bg-on-brand"],
  ["Земля района", "bg-ground"],
  ["Грань", "bg-edge"],
  ["Грань акцента", "bg-accent-edge"],
] as const;

const buttonColors = [
  "primary",
  "secondary",
  "tertiary",
  "link-color",
  "primary-destructive",
] as const;
const buttonSizes = ["xs", "sm", "md", "lg", "xl"] as const;
const icons = [
  ["Репозиторий", GitBranch01],
  ["Коммит", GitCommit],
  ["Здание", Building07],
  ["Ссылка", Link01],
  ["Ошибка", AlertTriangle],
] as const;
const badgeColors = ["gray", "brand", "error", "warning", "success"] as const;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <h2 className="text-lg">{title}</h2>
      {children}
    </Card>
  );
}

export function DevGallery() {
  return (
    // по атрибуту scripts/verify-no-gallery.ts ищет галерею в сборке
    <main
      data-dev-gallery="codeopolis-dev-gallery"
      className="mx-auto flex max-w-4xl flex-col gap-6 p-6"
    >
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-display-sm">Галерея</h1>
        <nav className="flex gap-2">
          <Button color="secondary" href="?theme=light">
            Светлая
          </Button>
          <Button color="secondary" href="?theme=dark">
            Тёмная
          </Button>
        </nav>
      </header>

      <Section title="Цвета">
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {swatches.map(([name, className]) => (
            <li key={className} className="flex items-center gap-3 text-sm">
              <span className={`size-10 shrink-0 rounded-lg border border-line ${className}`} />
              {name}
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Типографика">
        <p className="font-display text-display-md font-black">Заголовок Nunito 900</p>
        <p className="text-lg">Основной текст Inter: город растёт вместе с историей коммитов.</p>
        <p className="text-sm text-muted">Приглушённый текст: 1234567890, Codeopolis.</p>
      </Section>

      <Section title="Кнопки">
        {buttonColors.map((color) => (
          <div key={color} className="flex flex-wrap items-center gap-3">
            <Button color={color}>{color}</Button>
            <Button color={color} iconLeading={SearchLg}>
              С иконкой
            </Button>
            <Button color={color} isDisabled>
              Недоступна
            </Button>
            <Button color={color} isLoading showTextWhileLoading>
              Загрузка
            </Button>
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-3">
          {buttonSizes.map((size) => (
            <Button key={size} size={size}>
              {size}
            </Button>
          ))}
        </div>
      </Section>

      <Section title="Поля">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Обычное" placeholder="https://github.com/owner/repository" />
          <Input label="С подсказкой" hint="Только публичные репозитории" isRequired />
          <Input label="С ошибкой" defaultValue="github" hint="Нужна полная ссылка" isInvalid />
          <Input label="Недоступное" defaultValue="Значение" isDisabled />
          <Input label="С иконкой" icon={SearchLg} tooltip="Пояснение к полю" />
          <Input
            label="Длинное значение"
            defaultValue="https://github.com/very-long-organisation-name/very-long-repository-name-that-overflows"
          />
        </div>
      </Section>

      <Section title="Иконки">
        <ul className="flex flex-wrap gap-6">
          {icons.map(([name, icon]) => (
            <li key={name} className="flex flex-col items-center gap-3 text-sm">
              <IconTile icon={icon} />
              {name}
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Бейджи">
        <div className="flex flex-wrap items-center gap-3">
          {badgeColors.map((color) => (
            <Badge key={color} color={color}>
              {color}
            </Badge>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {badgeColors.map((color) => (
            <BadgeWithDot key={color} type="modern" color="gray">
              {color}
            </BadgeWithDot>
          ))}
        </div>
      </Section>
    </main>
  );
}
