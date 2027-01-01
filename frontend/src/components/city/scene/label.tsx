import { useEffect, useMemo } from "react";
import type { Tones } from "@/city/scene/paint";
import { labelTexture } from "./label-texture";

interface Props {
  text: string;
  x: number;
  y: number;
  z: number;
  // высота в долях кадра
  size: number;
  // та же высота в точках экрана
  pixels: number;
  // наибольшая ширина в высотах таблички
  widest: number;
  tones: Tones;
}

// подпись рисуется в самой сцене: Html из drei в React 19 ругается при размонтировании
export function Label({ text, x, y, z, size, pixels, widest, tones }: Props) {
  const { texture, ratio } = useMemo(
    () => labelTexture(text, pixels, tones, widest),
    [text, pixels, tones, widest],
  );
  useEffect(() => () => texture.dispose(), [texture]);

  // размер в долях кадра: подпись читается при любом приближении
  return (
    <sprite position={[x, y, z]} scale={[size * ratio, size, 1]}>
      <spriteMaterial
        map={texture}
        sizeAttenuation={false}
        depthTest={false}
        toneMapped={false}
        transparent
      />
    </sprite>
  );
}
