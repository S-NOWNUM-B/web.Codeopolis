import { SearchLg } from "@untitledui/icons";
import { Input } from "@/components/base/input/input";
import { Block } from "../Block";

const sizes = ["sm", "md", "lg"] as const;

export function Inputs() {
  return (
    <>
      <Block title="Состояния">
        <div className="@container">
          <div className="grid gap-4 @lg:grid-cols-2">
            <Input label="Пустое" placeholder="https://github.com/owner/repository" />
            <Input label="Заполненное" defaultValue="https://github.com/owner/repository" />
            <Input label="Обязательное" hint="Только публичные репозитории" isRequired />
            <Input label="С ошибкой" defaultValue="github" hint="Нужна полная ссылка" isInvalid />
            <Input label="Недоступное" defaultValue="Значение" isDisabled />
            <Input
              label="Длинное значение"
              defaultValue="https://github.com/very-long-organisation-name/very-long-repository-name-that-overflows"
            />
          </div>
        </div>
      </Block>
      <Block title="Части">
        <div className="@container">
          <div className="grid gap-4 @lg:grid-cols-2">
            <Input label="С иконкой" icon={SearchLg} />
            <Input label="С пояснением" tooltip="Пояснение к полю" />
            <Input label="С сочетанием клавиш" shortcut />
            <Input label="Пароль" type="password" defaultValue="example" />
          </div>
        </div>
      </Block>
      <Block title="Размеры">
        <div className="@container">
          <div className="grid gap-4 @lg:grid-cols-3">
            {sizes.map((size) => (
              <Input key={size} size={size} label={size} placeholder="Значение" />
            ))}
          </div>
        </div>
      </Block>
    </>
  );
}
