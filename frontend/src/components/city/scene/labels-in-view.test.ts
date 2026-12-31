// @vitest-environment node
import { PerspectiveCamera } from "three";
import { describe, expect, it } from "vite-plus/test";
import { cityOf, file, gone } from "@/city/fixtures";
import { buildScene } from "@/city/scene/build";
import { districtSizes, labelsInView } from "./labels-in-view";

const label = (district: number, x: number, z = 0) => ({
  text: `d${district}`,
  district,
  x,
  y: 0,
  z,
});

function camera() {
  const result = new PerspectiveCamera(32, 1, 1, 100);
  result.position.set(0, 0, 50);
  result.updateMatrixWorld();
  return result;
}

const districts = (labels: ReturnType<typeof labelsInView>) => labels.map((item) => item.district);

describe("подписи в кадре", () => {
  it("берёт только районы из кадра, крупные первыми", () => {
    // за спиной проекция точки тоже попадает в кадр
    const labels = [label(0, 0), label(1, 5), label(2, 60), label(3, -5), label(4, 0, 80)];

    expect(districts(labelsInView(labels, [1, 9, 99, 5, 99], camera()))).toEqual([1, 3, 0]);
  });

  it("не больше 24, при равенстве порядок прежний", () => {
    const labels = Array.from({ length: 40 }, (_, index) => label(index, 0));
    const sizes = labels.map(({ district }) => (district < 10 ? 1 : 2));

    expect(districts(labelsInView(labels, sizes, camera()))).toEqual(
      Array.from({ length: 24 }, (_, index) => index + 10),
    );
    expect(labelsInView(labels, sizes, camera(), 3)).toHaveLength(3);
  });

  it("размер района это число его стоящих домов", () => {
    const { scene } = buildScene(
      cityOf([
        ...Array.from({ length: 6 }, (_, index) => file(`a/f${index}.ts`)),
        ...Array.from({ length: 5 }, (_, index) => file(`b/f${index}.ts`)),
        ...Array.from({ length: 9 }, (_, index) => gone(`b/g${index}.ts`)),
      ]),
      "owner/name",
    );
    const sizes = districtSizes(scene);

    expect(scene.plan.labels).toHaveLength(2);
    expect(scene.plan.labels.map(({ text, district }) => [text, sizes[district]])).toEqual(
      expect.arrayContaining([
        ["a", 6],
        ["b", 5],
      ]),
    );
  });
});
