import type { FormEvent } from "react";
import type { Progress, Stage } from "@/api/analyses";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { CitySketch } from "@/components/city/city-sketch";
import { sampleCity } from "@/components/city/sample-city";

const stages: Record<Stage, string> = {
  CHECKING: "Проверяем репозиторий",
  DOWNLOADING: "Скачиваем репозиторий",
  RESOLVING: "Распаковываем историю",
  ANALYZING: "Читаем историю",
  SAVING: "Сохраняем город",
};

function count({ done, total }: Progress) {
  if (done === undefined) return "";
  return total === undefined ? `: ${done}` : `: ${done} из ${total}`;
}

interface Props {
  link: string;
  onLinkChange: (link: string) => void;
  onSubmit: () => void;
  isLoading?: boolean;
  progress?: Progress;
  error?: string;
  result?: string;
}

// вид главного экрана без запросов: им пользуются страница и мок
export function LandingView({
  link,
  onLinkChange,
  onSubmit,
  isLoading,
  progress,
  error,
  result,
}: Props) {
  function submit(event: FormEvent) {
    event.preventDefault();
    onSubmit();
  }

  return (
    <main className="grid min-h-dvh content-center items-center gap-10 px-6 py-8 lg:grid-cols-2 lg:content-stretch lg:px-16">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-6 lg:mx-0">
        <p className="font-display text-lg font-black">Codeopolis</p>
        <h1 className="text-display-md text-balance md:text-display-lg">
          Ваш репозиторий как город
        </h1>
        <p className="text-lg text-balance text-muted">
          Каждый файл становится домом. Этажи растут вместе с историей коммитов
        </p>
        <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <Input
            size="lg"
            aria-label="Ссылка на репозиторий"
            placeholder="https://github.com/owner/repository"
            value={link}
            // при native отказ сервера остаётся в поле и браузер не даёт отправить форму повторно
            validationBehavior="aria"
            onChange={onLinkChange}
            isInvalid={Boolean(error)}
            hint={error}
          />
          <Button type="submit" size="lg" isLoading={isLoading} showTextWhileLoading>
            {isLoading ? "Строим город" : "Построить город"}
          </Button>
        </form>
        <p role="status" className="text-muted">
          {result}
          {isLoading && progress && stages[progress.stage]}
          {/* числа меняются несколько раз в секунду, вслух объявляется только этап */}
          {isLoading && progress && <span aria-hidden="true">{count(progress)}</span>}
          {/* ошибка видна под полем, а здесь она объявляется вслух */}
          <span className="sr-only">{error}</span>
        </p>
      </div>
      {/* на широком экране город занимает всю свою половину и не выталкивает экран в прокрутку */}
      <div className="mx-auto w-full max-w-xl lg:relative lg:h-full lg:max-w-none lg:[&>svg]:absolute lg:[&>svg]:inset-0 lg:[&>svg]:h-full">
        <CitySketch label="Город из домов" houses={sampleCity} />
      </div>
    </main>
  );
}
