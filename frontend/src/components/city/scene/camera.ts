import { CameraControlsImpl } from "@react-three/drei/core/CameraControls";
import {
  Box3,
  MathUtils,
  type PerspectiveCamera,
  Plane,
  Raycaster,
  Spherical,
  Vector2,
  Vector3,
} from "three";
import type { Action } from "./actions";
import { createScrolls, type Scroll } from "./wheel";

// дольше этого кадр движения не считается
export const frameLimit = 1 / 30;

// угол обзора по вертикали: по нему же считается размер подписей
export const fov = 32;

const ground = new Plane(new Vector3(0, 1, 0));

// ближе камера не подходит
const closest = 14;

// с какой стороны и под каким углом город виден при первом показе
const [east, up, south] = [1.35, 1.75, 2.15];

// на узком экране камера отходит, иначе края города за кадром
export function homeView(radius: number, aspect: number): [number, number, number] {
  const fit = Math.max(1, 1.18 / aspect);
  // у города из пары домов расчётное место ближе предела, и камера стояла бы среди домов
  const size = Math.max(radius * fit, closest / Math.hypot(east, up, south));
  return [size * east, size * up, size * south];
}

// чем дальше камера, тем дальше передняя плоскость: иначе на большом городе дороги мерцают
export const nearFor = (distance: number) => Math.max(1, distance / 50);

export class CityCamera extends CameraControlsImpl {
  private readonly scrolls = createScrolls();
  // прокрутка, которую сейчас разбирает библиотека; у перетаскивания её нет
  private scroll: Scroll | null = null;

  constructor(...options: ConstructorParameters<typeof CameraControlsImpl>) {
    super(...options);
    const truck = this._truckInternal;
    // Firefox отдаёт колесо вбок строками, а библиотека считает их пикселями
    this._truckInternal = (x, y, offset, screen) => {
      const unit = this.takeScroll()?.unit ?? 1;
      truck(x * unit, y * unit, offset, screen);
    };
  }

  // на одну прокрутку библиотека вызывает один обработчик: следующий вызов уже не её
  private takeScroll() {
    const scroll = this.scroll;
    this.scroll = null;
    return scroll;
  }

  // drei передаёт паузу как есть: после простоя первый кадр прыгал бы
  override update(delta: number) {
    const moved = super.update(Math.min(delta, frameLimit));
    const camera = this.camera as PerspectiveCamera;
    const near = nearFor(this.distance);
    if (camera.near !== near) {
      camera.near = near;
      camera.updateProjectionMatrix();
    }
    return moved;
  }

  gestures() {
    const { ACTION } = CameraControlsImpl;
    this.mouseButtons = {
      left: ACTION.ROTATE,
      // не DOLLY: с ним расстояние меняется сразу, а цель доплывает, и город дёргается
      middle: ACTION.ZOOM,
      right: ACTION.SCREEN_PAN,
      wheel: ACTION.SCREEN_PAN,
    };
    this.touches = {
      one: ACTION.TOUCH_ROTATE,
      // в типах библиотеки этого действия нет, хотя её код его выполняет; обычный TRUCK
      // двигал бы цель по вертикали и упирался в границу земли
      two: ACTION.TOUCH_DOLLY_SCREEN_PAN as typeof ACTION.TOUCH_DOLLY_TRUCK,
      three: ACTION.TOUCH_SCREEN_PAN,
    };
    this.dollyToCursor = true;
    // город едет за пальцем, а не вдвое быстрее
    this.truckSpeed = 1;
    // без инерции и покачивания: жест ведёт камеру напрямую, кнопка даёт короткий разгон
    this.draggingSmoothTime = 0;
    this.smoothTime = 0.1;
    // перетаскивание на высоту кадра это меньше пол-оборота, а не полный круг
    this.azimuthRotateSpeed = 0.45;
    this.polarRotateSpeed = 0.3;
  }

  // библиотека не различает мышь и тачпад: действие выбирается до её обработчика
  readWheel(event: WheelEvent) {
    const { ACTION } = CameraControlsImpl;
    this.scroll = this.scrolls(event);
    this.mouseButtons.wheel = this.scroll.zooms ? ACTION.ZOOM : ACTION.SCREEN_PAN;
  }

  // ограничения наклона, дистанции и ухода за город
  limit(radius: number, aspect: number) {
    // город не круглый: дальше этой доли радиуса в кадре может остаться только пустота
    const reach = radius * 0.65;
    this.setBoundary(new Box3(new Vector3(-reach, 0, -reach), new Vector3(reach, 0, reach)));
    this.minDistance = closest;
    // предел считается по ширине кадра: после расширения камера может стоять дальше него,
    // и первое же отдаление притянуло бы её ближе
    this.maxDistance = Math.max(
      Math.hypot(...homeView(radius, aspect)) * 1.4,
      this.getSpherical(new Spherical()).radius,
    );
    // положе этого камера уходит к горизонту и приближение к курсору тянет её под землю
    this.maxPolarAngle = 1.2;
  }

  // один шаг кнопки или клавиши: сдвигается только цель, разгон и остановку даёт камера
  drive(actions: Action[], seconds: number) {
    const sum = (plus: Action, minus: Action) =>
      actions.reduce((total, a) => total + (a === plus ? 1 : a === minus ? -1 : 0), 0);
    const turn = sum("turnLeft", "turnRight");
    // вверх значит к виду сверху
    const tilt = sum("tiltUp", "tiltDown");
    if (turn || tilt) void this.rotate(-turn * 1.4 * seconds, -tilt * 0.9 * seconds, true);
    const zoom = sum("zoomIn", "zoomOut");
    if (zoom) {
      const { radius } = this.getSpherical(new Spherical());
      void this.dollyTo(radius * 0.4 ** (Math.sign(zoom) * seconds), true);
    }
    const ahead = sum("forward", "back");
    const side = sum("right", "left");
    if (!ahead && !side) return;
    // скорость растёт с высотой
    const step = (this.distance * 0.7 * seconds) / Math.hypot(ahead, side);
    void this.truck(side * step, 0, true);
    void this.forward(ahead * step, true);
  }

  goHome(position: [number, number, number]) {
    const home = new Spherical().setFromVector3(new Vector3(...position));
    const { theta } = this.getSpherical(new Spherical());
    // накрученные обороты не отматываются, камера идёт коротким путём
    const turn = Math.atan2(Math.sin(home.theta - theta), Math.cos(home.theta - theta));
    void this.rotateTo(theta + turn, home.phi, true);
    void this.dollyTo(home.radius, true);
    void this.moveTo(0, 0, 0, true);
  }

  look(distance: number, azimuth: number) {
    void this.rotateTo(azimuth, this.polarAngle, false);
    void this.dollyTo(distance, false);
  }

  // библиотека меняет camera.zoom, а тогда растут и подписи: приближаем расстоянием
  protected override _zoomInternal = (delta: number, x: number, y: number) => {
    // силу прокрутки библиотека считает по-разному на Mac и в других системах
    this.approach(this.takeScroll()?.share ?? 0.95 ** -delta, x, y);
  };

  protected override _dollyInternal = (delta: number, x: number, y: number) => {
    this.approach(0.95 ** -delta, x, y);
  };

  // штатное приближение к курсору тянет цель по плоскости экрана и отрывает её от земли,
  // поэтому здесь на месте остаётся точка земли под курсором
  private approach(share: number, x: number, y: number) {
    const target = this.getTarget(new Vector3());
    const position = this.getPosition(new Vector3());
    const distance = position.distanceTo(target);
    const next = MathUtils.clamp(distance * share, this.minDistance, this.maxDistance);
    // луч строится из конечного положения камеры, чтобы частые щипки не копили ошибку
    const probe = (this.camera as PerspectiveCamera).clone();
    probe.position.copy(position);
    probe.lookAt(target);
    probe.updateMatrixWorld();
    const raycaster = new Raycaster();
    raycaster.setFromCamera(new Vector2(x, y), probe);
    const point = raycaster.ray.intersectPlane(ground, new Vector3());
    void this.dollyTo(next, true);
    if (!point) return;
    target
      .sub(point)
      .multiplyScalar(next / distance)
      .add(point);
    void this.moveTo(target.x, 0, target.z, true);
  }
}
