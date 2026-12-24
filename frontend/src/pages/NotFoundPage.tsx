import { Button } from "@/components/base/buttons/button";
import { CitySketch } from "@/components/city/city-sketch";
import { StatusScreen } from "@/components/status-screen";

export function NotFoundPage() {
  return (
    <StatusScreen
      // пустой участок из эскиза города: на этом месте ничего не построено
      art={
        <div className="w-32">
          <CitySketch
            label="Пустой участок"
            houses={[{ column: 0, row: 0, floors: 1, state: "removed" }]}
          />
        </div>
      }
      title="Здесь пустой участок"
      text="Такой страницы нет. Возможно, ссылка устарела"
    >
      <Button href="/">На главную</Button>
    </StatusScreen>
  );
}
