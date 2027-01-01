import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vite-plus/test";
import {
  fitText,
  keepApart,
  labelSize,
  mapNames,
  plate,
  spritePixels,
  visibleLabels,
  widestLabel,
} from "./label-fit";

// кегль видимого текста при такой доле кадра
const textSize = (width: number, height: number) =>
  (labelSize(width, height) * spritePixels(height) * plate.font) / plate.height;

describe("подписи районов на экране", () => {
  it("зеркальные папки подписаны коротко и различимо", () => {
    const twins = ["main", "test"].map((set) => `shop/src/${set}/java/com/acme/catalog/api`);

    expect(mapNames([...twins, "docs", "web/…/pages/dev"])).toEqual([
      "main/…/catalog/api",
      "test/…/catalog/api",
      "docs",
      "web/…/pages/dev",
    ]);
  });

  it.each([
    ["общая папка", (module: string) => `services/${module}`],
    ["модули в корне", (module: string) => module],
  ])("папки нескольких модулей различимы и на телефоне: %s", (_, at) => {
    const paths = ["orders", "billing"].flatMap((module) =>
      ["main", "test"].flatMap((set) =>
        ["api", "domain"].map((end) => `${at(module)}/src/${set}/java/com/acme/${end}`),
      ),
    );
    // столько букв остаётся у подписи на экране 375
    const names = mapNames(paths).map((name) => fitText(name, 24, (text) => text.length));

    expect(names[0]).toBe("orders/…/main/…/api");
    expect(new Set(names).size).toBe(paths.length);
  });

  it("если сокращённые имена совпали, остаётся больше папок", () => {
    const paths = ["a/m/x/p/api", "a/t/x/p/api", "b/m/x/p/api", "a/m/x/q/api", "b/t/x/q/api"];

    expect(new Set(mapNames(paths)).size).toBe(paths.length);
  });

  it("длинное имя теряет середину, а короткое остаётся целым", () => {
    const measure = (text: string) => Array.from(text).length * 10;

    expect(fitText("web/billing", 110, measure)).toBe("web/billing");
    expect(fitText("catalog-service/controller", 110, measure)).toBe("cata…roller");
    // знак из двух половин не разрезается
    expect(fitText("🏠".repeat(9), 50, measure)).toBe("🏠…🏠🏠🏠");
  });

  it("табличка не шире половины телефона и не растёт на большом экране", () => {
    expect(widestLabel(375)).toBeLessThan(375 / 2);
    expect(widestLabel(2560)).toBe(widestLabel(1440));
  });

  it.each([
    [375, 560],
    [375, 700],
    [768, 500],
    [1440, 420],
  ])("на кадре %i×%i текст не мельче 11px", (width, height) => {
    expect(textSize(width, height)).toBeGreaterThanOrEqual(11 - 1e-9);
  });

  it("на большом кадре размер остаётся долей кадра", () => {
    expect(labelSize(1440, 900)).toBeCloseTo(0.018);
  });

  it("уступает место той, что стоит раньше в списке", () => {
    const box = (x: number, y: number) => ({ x, y, width: 80, height: 24 });

    expect(keepApart([box(0, 0), box(40, 10), box(90, 0), box(0, 30)])).toEqual([
      true,
      false,
      true,
      true,
    ]);
  });
});

describe("подписи на широком кадре", () => {
  it("налезающая подпись тоже уступает крупной", () => {
    const camera = new PerspectiveCamera(32, 1440 / 800, 1, 100);
    camera.position.set(0, 0, 10);
    camera.updateMatrixWorld();
    const sprite = { position: new Vector3(), scale: new Vector3(0.1, 0.02, 1) };
    const aside = { ...sprite, position: new Vector3(3, 0, 0) };

    expect(visibleLabels([sprite, sprite, aside], camera, 1440, 800)).toEqual([true, false, true]);
  });
});
