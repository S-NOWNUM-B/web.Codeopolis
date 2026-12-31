import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Group } from "three";
import type { SceneData } from "@/city/scene/build";
import type { Tones } from "@/city/scene/paint";
import { Label } from "./label";
import { labelSize, mapNames, spritePixels, visibleLabels, widestLabel } from "./label-fit";
import { labelFont } from "./label-texture";

type DistrictLabels = SceneData["plan"]["labels"];

// холст не ждёт шрифт сам: без загрузки первая подпись осталась бы запасным шрифтом
function useLabelFont(all: DistrictLabels) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let current = true;
    const show = () => {
      if (current) setReady(true);
    };
    // шрифт разбит по алфавитам, и браузер берёт только части, нужные для этого текста
    const text = all.map((label) => label.text).join("") + "…";
    document.fonts.load(labelFont, text).then(show, show);
    return () => {
      current = false;
    };
  }, [all]);
  return ready;
}

interface Props {
  // все подписи города: по ним выбираются части шрифта
  all: DistrictLabels;
  // подписи в кадре от крупных районов к мелким: в этом порядке они уступают друг другу место
  shown: DistrictLabels;
  tones: Tones;
}

export function Labels({ all, shown, tones }: Props) {
  const group = useRef<Group>(null);
  const width = useThree((state) => state.size.width);
  const height = useThree((state) => state.size.height);
  const dpr = useThree((state) => state.viewport.dpr);
  const ready = useLabelFont(all);
  const size = labelSize(width, height);
  const tall = size * spritePixels(height);
  const pixels = Math.round(tall * dpr);
  const widest = widestLabel(width) / tall;
  const names = useMemo(() => {
    const short = mapNames(all.map(({ text }) => text));
    return new Map(all.map(({ district }, index) => [district, short[index]]));
  }, [all]);

  // приоритет по умолчанию идёт после камеры, поэтому видимость считается по её новому месту
  useFrame(({ camera }) => {
    const sprites = group.current?.children ?? [];
    camera.updateMatrixWorld();
    const visible = visibleLabels(sprites, camera, width, height);
    sprites.forEach((sprite, index) => (sprite.visible = visible[index] ?? true));
  });

  return (
    <group ref={group}>
      {ready &&
        shown.map((label) => (
          <Label
            key={label.district}
            {...label}
            text={names.get(label.district) ?? label.text}
            size={size}
            pixels={pixels}
            widest={widest}
            tones={tones}
          />
        ))}
    </group>
  );
}
