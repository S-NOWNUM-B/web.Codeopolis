import { CameraControls } from "@react-three/drei/core/CameraControls";
import { useFrame, useThree } from "@react-three/fiber";
import { type Ref, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { type CityControls, createHolds } from "./actions";
import { CityCamera, frameLimit, homeView, type Swipe } from "./camera";
import { actionOfKey } from "./keys";

interface Props {
  radius: number;
  wheel: Swipe;
  controls: Ref<CityControls>;
  // началось управление камерой
  onStart: () => void;
  // камера остановилась
  onSleep: () => void;
}

export function Navigation({ radius, wheel, controls: handle, onStart, onSleep }: Props) {
  const camera = useRef<CityCamera>(null);
  const canvas = useThree((state) => state.gl.domElement);
  const invalidate = useThree((state) => state.invalidate);
  const { width, height } = useThree((state) => state.size);
  const [holds] = useState(createHolds);
  const placed = useRef(false);

  useEffect(() => camera.current?.gestures(wheel), [wheel]);

  useEffect(() => {
    const controls = camera.current;
    if (!controls) return;
    // при смене размера окна положение камеры остаётся, ставится она только при первом показе
    if (!placed.current) {
      void controls.setLookAt(...homeView(radius, width / height), 0, 0, 0, false);
      placed.current = true;
    }
    // после установки: предел отдаления учитывает, где камера стоит сейчас
    controls.limit(radius, width / height);
    invalidate();
  }, [radius, width, height, invalidate]);

  useEffect(() => {
    // библиотека не различает модификаторы: действие левой кнопки выбирается до её обработчика
    const choose = (event: PointerEvent) => {
      const controls = camera.current;
      if (!controls) return;
      const { ACTION } = CityCamera;
      controls.mouseButtons.left = event.shiftKey ? ACTION.SCREEN_PAN : ACTION.ROTATE;
    };
    canvas.addEventListener("pointerdown", choose, true);
    return () => canvas.removeEventListener("pointerdown", choose, true);
  }, [canvas]);

  const finish = useCallback(
    (source: string) => {
      const rest = holds.release(source);
      if (!rest) return;
      camera.current?.drive([rest.action], rest.seconds);
      invalidate();
    },
    [holds, invalidate],
  );

  useImperativeHandle(
    handle,
    () => ({
      hold(action) {
        holds.press(action, action);
        onStart();
        invalidate();
      },
      release: finish,
      reset() {
        holds.clear();
        camera.current?.goHome(homeView(radius, width / height));
        onStart();
        invalidate();
      },
      look(distance, azimuth) {
        camera.current?.look(distance, azimuth);
        invalidate();
      },
    }),
    [holds, finish, invalidate, onStart, radius, width, height],
  );

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      // с Cmd система не присылает отпускание остальных клавиш
      if (event.metaKey || event.ctrlKey || event.altKey) {
        holds.clear();
        return;
      }
      const action = actionOfKey(event);
      if (!action) return;
      event.preventDefault();
      holds.press(event.code, action);
      onStart();
      invalidate();
    };
    const up = (event: KeyboardEvent) => finish(event.code);
    const drop = () => holds.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", drop);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", drop);
      drop();
    };
  }, [holds, finish, invalidate, onStart]);

  // раньше самой камеры (у drei приоритет -1), чтобы сдвиг попал в тот же кадр
  useFrame((_, delta) => {
    const seconds = Math.min(delta, frameLimit);
    const actions = holds.advance(seconds);
    if (actions.length === 0) return;
    camera.current?.drive(actions, seconds);
    invalidate();
  }, -2);

  return (
    <CameraControls
      ref={camera}
      impl={CityCamera}
      onControlStart={onStart}
      onControl={onStart}
      onSleep={onSleep}
    />
  );
}
