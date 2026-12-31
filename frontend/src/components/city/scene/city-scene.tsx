import { addAfterEffect, Canvas, useThree } from "@react-three/fiber";
import {
  memo,
  type Ref,
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { WebGLRenderer } from "three";
import { useTheme } from "@/app/theme";
import type { SceneData } from "@/city/scene/build";
import { fov, isBig } from "@/city/scene/cells";
import { readTones } from "@/city/scene/paint";
import type { CityControls } from "./actions";
import { homeView } from "./camera";
import { type CityEvents, cityView } from "./city-view";
import { Labels } from "./labels";
import { districtSizes, labelsInView } from "./labels-in-view";
import { Navigation } from "./navigation";
import { watchPointer } from "./pointer";

export type { Hover } from "./city-view";

const shadowMap = 2048;

interface Events extends CityEvents {
  // после каждого нарисованного кадра
  onFrame?: (renderer: WebGLRenderer) => void;
}

interface CityProps {
  scene: SceneData;
  controls: Ref<CityControls>;
  events: RefObject<Events>;
}

function City({ scene, controls, events }: CityProps) {
  const get = useThree((state) => state.get);
  const theme = useTheme();
  const look = useMemo(
    () => ({ theme, tones: readTones(getComputedStyle(document.documentElement)) }),
    [theme],
  );
  const view = useMemo(() => cityView(scene, get, () => events.current), [scene, get, events]);
  const sizes = useMemo(() => districtSizes(scene), [scene]);
  const [shown, setShown] = useState<SceneData["plan"]["labels"]>([]);
  const { labels, radius: r } = scene.plan;
  const { tones } = look;
  const shade = r * 1.2;
  const depth = r * 5;
  // запас от полос на земле растёт вместе с точкой карты теней, а у малого города не меньше 0,15
  const bias = Math.max(0.15, ((shade * 2) / shadowMap) * 1.7);

  // от этого обработчика зависит удержание кнопок пульта: он не меняется, пока город тот же
  const settle = useCallback(() => {
    view.review();
    const { camera } = get();
    camera.updateMatrixWorld();
    setShown(labelsInView(labels, sizes, camera));
  }, [view, get, labels, sizes]);

  // до первого кадра: сетки без красок чёрные
  useLayoutEffect(() => view.paint(look), [view, look]);

  // сцена неподвижна: тени считаются один раз, а не на каждый кадр движения камеры
  useLayoutEffect(() => {
    const canvas = get().gl.domElement;
    const cast = () => {
      const { gl, invalidate } = get();
      gl.shadowMap.autoUpdate = false;
      gl.shadowMap.needsUpdate = true;
      invalidate();
    };
    cast();
    // телефон отбирает контекст у свёрнутой вкладки, и карта теней возвращается пустой
    canvas.addEventListener("webglcontextrestored", cast);
    return () => canvas.removeEventListener("webglcontextrestored", cast);
  }, [get, view]);

  // окна нужны сразу, а подписи придут с первой остановкой камеры
  useEffect(() => {
    view.review();
    return () => view.close();
  }, [view]);
  useEffect(() => watchPointer(get().gl.domElement, view.point), [get, view]);
  useEffect(() => addAfterEffect(() => events.current.onFrame?.(get().gl)), [get, events]);

  return (
    <>
      <hemisphereLight color={tones.sky} groundColor={tones.earth} intensity={tones.ambient} />
      <directionalLight
        castShadow
        color={tones.sunColor}
        intensity={tones.sun}
        position={[r * 0.9, r * 1.2, r * 0.35]}
        shadow-mapSize={[shadowMap, shadowMap]}
        shadow-camera-left={-shade}
        shadow-camera-right={shade}
        shadow-camera-top={shade}
        shadow-camera-bottom={-shade}
        shadow-camera-near={0.5}
        shadow-camera-far={depth}
        shadow-bias={-bias / (depth - 0.5)}
        shadow-normalBias={0.04}
      />
      <primitive object={view.group} />
      <Labels all={labels} shown={shown} tones={tones} />
      <Navigation radius={r} controls={controls} onStart={view.start} onSleep={settle} />
    </>
  );
}

const powerSaving = { powerPreference: "default" } as const;

// подсказка перерисовывает страницу на каждое движение мыши, а холст при этом не трогается
const Stage = memo(function Stage(props: CityProps) {
  const { houses, windows, plan } = props.scene;
  // положение камеры задаётся один раз, дальше им владеет управление
  const [lens] = useState(() => ({
    fov,
    near: 1,
    far: plan.radius * 40,
    position: homeView(plan.radius, window.innerWidth / window.innerHeight),
  }));

  return (
    // кадры только по изменению: постоянная отрисовка греет ноутбук
    <Canvas
      flat
      // на большом городе в карте теней на дом приходятся считаные точки
      shadows={isBig(houses, windows) ? false : "percentage"}
      frameloop="demand"
      dpr={[1, 2]}
      // без этого fiber просит мощную видеокарту, и ноутбук с двумя держит её включённой и в покое
      gl={powerSaving}
      camera={lens}
    >
      <City {...props} />
    </Canvas>
  );
});

interface Props extends Events {
  // для другого города нужен новый key: камера ставится по первому
  scene: SceneData;
  controls: Ref<CityControls>;
}

export function CityScene({ scene, controls, ...rest }: Props) {
  const events = useRef<Events>(rest);
  useLayoutEffect(() => {
    events.current = rest;
  });
  return <Stage scene={scene} controls={controls} events={events} />;
}
