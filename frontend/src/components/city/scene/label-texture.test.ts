import { LinearFilter } from "three";
import { describe, expect, it } from "vite-plus/test";
import { flatTones } from "@/city/fixtures";
import { labelTexture } from "./label-texture";

describe("картинка подписи", () => {
  // уменьшение большой картинки видеокартой мылит буквы
  it("рисуется в размер экрана и без уменьшенных копий", () => {
    const { texture, ratio } = labelTexture("web/billing", 44, flatTones("#ffffff"));
    const canvas = texture.image as HTMLCanvasElement;

    expect(canvas.height).toBe(44);
    expect(canvas.width / canvas.height).toBeCloseTo(ratio);
    expect(texture.generateMipmaps).toBe(false);
    expect(texture.minFilter).toBe(LinearFilter);
  });
});
