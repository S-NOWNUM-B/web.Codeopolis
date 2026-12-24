import { ArrowRight, SearchLg } from "@untitledui/icons";
import { Button, styles } from "@/components/base/buttons/button";
import { Block } from "../Block";

// списки берутся из самого компонента: новый вариант появится здесь без правки галереи
const colors = Object.keys(styles.colors) as Array<keyof typeof styles.colors>;
const sizes = Object.keys(styles.sizes) as Array<keyof typeof styles.sizes>;

export function Actions() {
  return (
    <>
      {colors.map((color) => (
        <Block key={color} title={color}>
          <div className="@container">
            <div className="grid grid-cols-2 items-center gap-3 @lg:grid-cols-3">
              <Button color={color}>Обычная</Button>
              <Button color={color} iconLeading={SearchLg}>
                Иконка слева
              </Button>
              <Button color={color} iconTrailing={ArrowRight}>
                Иконка справа
              </Button>
              {/* обёртка не даёт сетке растянуть квадратную кнопку */}
              <div className="flex justify-center">
                <Button color={color} iconLeading={SearchLg} aria-label="Только иконка" />
              </div>
              <Button color={color} isDisabled>
                Недоступна
              </Button>
              <Button color={color} isLoading showTextWhileLoading>
                Загрузка
              </Button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {sizes.map((size) => (
              <Button key={size} color={color} size={size}>
                {size}
              </Button>
            ))}
          </div>
        </Block>
      ))}
    </>
  );
}
