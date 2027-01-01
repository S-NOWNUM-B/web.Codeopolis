import { LinearFilter } from "three";
import { describe, expect, it, vi } from "vite-plus/test";
import { flatTones } from "@/city/fixtures";
import { labelTexture } from "./label-texture";

describe("картинка подписи", () => {
  it("длинное имя сокращается до предела ширины", () => {
    const fillText = vi.fn();
    const context = {
      measureText: (text: string) => ({ width: text.length * 20 }),
      ...Object.fromEntries(
        ["scale", "beginPath", "roundRect", "fill", "stroke"].map((name) => [name, () => {}]),
      ),
      fillText,
    };
    const spy = vi.spyOn(HTMLCanvasElement.prototype, "getContext");
    spy.mockReturnValue(context as unknown as null);

    const { ratio } = labelTexture("catalog-service/controller", 72, flatTones("#ffffff"), 4);
    spy.mockRestore();

    expect(ratio).toBeLessThanOrEqual(4);
    expect(fillText.mock.calls[0]![0]).toMatch(/^cat.*….*ller$/);
  });

  // уменьшение большой картинки видеокартой мылит буквы
  it("рисуется в размер экрана и без уменьшенных копий", () => {
    const { texture, ratio } = labelTexture("web/billing", 44, flatTones("#ffffff"), 10);
    const canvas = texture.image as HTMLCanvasElement;

    expect(canvas.height).toBe(44);
    expect(canvas.width / canvas.height).toBeCloseTo(ratio);
    expect(texture.generateMipmaps).toBe(false);
    expect(texture.minFilter).toBe(LinearFilter);
  });
});
