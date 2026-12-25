import { GitBranch01, GitCommit, Building07, Link01, AlertTriangle } from "@untitledui/icons";
import { IconTile } from "@/components/foundations/icon-tile";
import { Block } from "../Block";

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
  ["Окно", "bg-window"],
  ["Крыша", "bg-roof"],
  ["Крыша в тени", "bg-roof-shade"],
] as const;
const icons = [
  ["Репозиторий", GitBranch01],
  ["Коммит", GitCommit],
  ["Здание", Building07],
  ["Ссылка", Link01],
  ["Ошибка", AlertTriangle],
] as const;

export function Foundations() {
  return (
    <>
      <Block title="Цвета">
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-4">
          {swatches.map(([name, className]) => (
            <li key={className} className="flex items-center gap-3 text-sm">
              <span className={`size-10 shrink-0 rounded-lg border border-line ${className}`} />
              <span className="flex flex-col">
                {name}
                <code className="text-xs text-muted select-all">{className}</code>
              </span>
            </li>
          ))}
        </ul>
      </Block>
      <Block title="Типографика">
        <p className="font-display text-display-md font-black">Заголовок Nunito 900</p>
        <p className="text-lg">Основной текст Inter: город растёт вместе с историей коммитов</p>
        <p className="text-sm text-muted">Приглушённый текст: 1234567890, Codeopolis</p>
      </Block>
      <Block title="Отдельные иконки" note="Плитка-кнопка только там, где иконка стоит сама">
        <ul className="flex flex-wrap gap-6">
          {icons.map(([name, icon]) => (
            <li key={name} className="flex flex-col items-center gap-3 text-sm">
              <IconTile icon={icon} />
              {name}
            </li>
          ))}
        </ul>
      </Block>
    </>
  );
}
