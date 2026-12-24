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
  const variant = search.get("variant") ?? "street";
  const state = search.get("state") ?? "empty";
  const split = variant === "split";

  return (
    <main
      data-dev-gallery={devMarker}
      className={
        split
          ? "mx-auto grid min-h-dvh max-w-6xl content-center items-center gap-10 px-6 py-10 lg:grid-cols-2"
          : "mx-auto flex min-h-dvh max-w-6xl flex-col gap-8 px-6 py-8"
      }
    >
      {/* в варианте с городом снизу текст и город стоят на одной оси */}
      <div
        className={
          split
            ? "mx-auto flex w-full max-w-xl flex-col gap-6 lg:mx-0"
            : "mx-auto flex w-full max-w-xl flex-col gap-6 text-center"
        }
      >
        <p className="font-display text-lg font-black">Codeopolis</p>
        <h1 className="text-display-md text-balance md:text-display-lg">
          Ваш репозиторий как город
        </h1>
        <p className="text-lg text-balance text-muted">
          Каждый файл становится домом. Этажи растут вместе с историей коммитов.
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
      <figure className={split ? "mx-auto w-full max-w-xl" : "flex min-h-56 flex-1 flex-col"}>
        {/* в варианте снизу город занимает остаток высоты, чтобы экран помещался целиком */}
        <div
          className={split ? "" : "relative flex-1 [&>svg]:absolute [&>svg]:inset-0 [&>svg]:h-full"}
        >
          <CitySketch label="Пример города" houses={state === "loading" ? building : sampleCity} />
        </div>
        <figcaption className="mt-2 text-center text-sm text-muted">
          Пример, не настоящий репозиторий
        </figcaption>
      </figure>
    </main>
  );
}
