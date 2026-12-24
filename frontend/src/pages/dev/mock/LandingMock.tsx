import { useSearchParams } from "react-router";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { CitySketch, type House } from "../city-sketch";
import { devMarker } from "../marker";
import { sampleCity } from "../sample-city";

const link = "https://github.com/owner/repository";

// пока история читается, стоят только леса
const building: House[] = sampleCity.map((house) => ({ ...house, state: "new" }));

export function LandingMock() {
  const [search] = useSearchParams();
  const state = search.get("state") ?? "empty";

  return (
    <main
      data-dev-gallery={devMarker}
      className="grid min-h-dvh content-center items-center gap-10 px-6 py-8 lg:grid-cols-2 lg:content-stretch lg:px-16"
    >
      <div className="mx-auto flex w-full max-w-xl flex-col gap-6 lg:mx-0">
        <p className="font-display text-lg font-black">Codeopolis</p>
        <h1 className="text-display-md text-balance md:text-display-lg">
          Ваш репозиторий как город
        </h1>
        <p className="text-lg text-balance text-muted">
          Каждый файл становится домом. Этажи растут вместе с историей коммитов
        </p>
        {/* мок ничего не отправляет: состояние задаёт переключатель */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <Input
            key={state}
            size="lg"
            aria-label="Ссылка на репозиторий"
            placeholder={link}
            defaultValue={state === "empty" ? "" : state === "error" ? "github" : link}
            isInvalid={state === "error"}
            isDisabled={state === "loading"}
            hint={state === "error" ? "Нужна полная ссылка на публичный репозиторий" : undefined}
          />
          <Button size="lg" isLoading={state === "loading"} showTextWhileLoading>
            {state === "loading" ? "Читаем историю" : "Построить город"}
          </Button>
        </div>
      </div>
      {/* на широком экране город занимает всю свою половину и не выталкивает экран в прокрутку */}
      <div className="mx-auto w-full max-w-xl lg:relative lg:h-full lg:max-w-none lg:[&>svg]:absolute lg:[&>svg]:inset-0 lg:[&>svg]:h-full">
        <CitySketch label="Город из домов" houses={state === "loading" ? building : sampleCity} />
      </div>
    </main>
  );
}
