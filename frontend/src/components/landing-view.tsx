import type { FormEvent } from "react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { CitySketch } from "@/components/city/city-sketch";
import { sampleCity } from "@/components/city/sample-city";

interface Props {
  link: string;
  onLinkChange: (link: string) => void;
  onSubmit: () => void;
  isLoading?: boolean;
  error?: string;
  result?: string;
}

// вид главного экрана без запросов: им пользуются страница и мок
export function LandingView({ link, onLinkChange, onSubmit, isLoading, error, result }: Props) {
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
            isDisabled={isLoading}
            hint={error}
          />
          <Button type="submit" size="lg" isLoading={isLoading} showTextWhileLoading>
            {isLoading ? "Читаем историю" : "Построить город"}
          </Button>
        </form>
        <p role="status" className="text-muted">
          {result}
          {/* ошибка видна под полем, а здесь она объявляется вслух */}
          <span className="sr-only">{isLoading ? "Читаем историю" : error}</span>
        </p>
      </div>
      {/* на широком экране город занимает всю свою половину и не выталкивает экран в прокрутку */}
      <div className="mx-auto w-full max-w-xl lg:relative lg:h-full lg:max-w-none lg:[&>svg]:absolute lg:[&>svg]:inset-0 lg:[&>svg]:h-full">
        <CitySketch label="Город из домов" houses={sampleCity} />
      </div>
    </main>
  );
}
