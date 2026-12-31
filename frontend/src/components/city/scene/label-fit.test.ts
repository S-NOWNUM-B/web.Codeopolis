import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vite-plus/test";
import { keepApart, labelSize, plate, spritePixels, visibleLabels } from "./label-fit";

// кегль видимого текста при такой доле кадра
const textSize = (width: number, height: number) =>
  (labelSize(width, height) * spritePixels(height) * plate.font) / plate.height;

describe("подписи районов на экране", () => {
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
