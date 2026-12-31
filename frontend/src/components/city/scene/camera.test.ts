import * as THREE from "three";
import { describe, expect, it } from "vite-plus/test";
import { type Action, createHolds, tap } from "./actions";
import { CityCamera, homeView, nearFor } from "./camera";

CityCamera.install({ THREE });

const radius = 40;

// камера в исходном виде города на холсте 800×600
function open(size = radius) {
  const element = document.createElement("div");
  element.getBoundingClientRect = () => new DOMRect(0, 0, 800, 600);
  const camera = new THREE.PerspectiveCamera(32, 800 / 600, 1, 2000);
  camera.position.set(...homeView(size, 800 / 600));
  const controls = new CityCamera(camera, element);
  controls.gestures();
  element.addEventListener("wheel", (event) => controls.readWheel(event), true);
  controls.limit(size, 800 / 600);
  const settle = () => {
    for (let frame = 0; frame < 600; frame++) controls.update(1 / 60);
    camera.updateMatrixWorld();
  };
  const wheel = (init: WheelEventInit) =>
    element.dispatchEvent(new WheelEvent("wheel", { cancelable: true, ...init }));
  const pointer = (on: EventTarget, type: string, x: number, y: number, buttons = 1) =>
    on.dispatchEvent(
      new PointerEvent(type, {
        pointerId: 1,
        pointerType: "mouse",
        clientX: x,
        clientY: y,
        buttons,
      }),
    );
  const drag = (dx: number, dy: number) => {
    pointer(element, "pointerdown", 400, 300);
    pointer(document, "pointermove", 400 + dx, 300 + dy);
    pointer(document, "pointerup", 400 + dx, 300 + dy, 0);
  };
  return { camera, controls, element, pointer, settle, wheel, drag };
}

// точка земли под указанным местом холста
function under(camera: THREE.PerspectiveCamera, x: number, y: number) {
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(new THREE.Vector2((x / 800) * 2 - 1, 1 - (y / 600) * 2), camera);
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0));
  return raycaster.ray.intersectPlane(ground, new THREE.Vector3()) ?? new THREE.Vector3();
}

const target = (controls: CityCamera) => controls.getTarget(new THREE.Vector3());

describe("камера города", () => {
  it("после паузы не прыгает в первом кадре", () => {
    const { controls } = open();
    const start = controls.azimuthAngle;
    void controls.rotate(1, 0, true);

    controls.update(10);

    expect(Math.abs(controls.azimuthAngle - start)).toBeLessThan(0.15);
  });

  it("перетаскивание ведёт камеру за пальцем без инерции", () => {
    const { controls, settle, drag } = open();
    const start = controls.azimuthAngle;

    drag(100, 0);
    controls.update(1 / 60);
    const first = controls.azimuthAngle;
    settle();

    expect(Math.abs(controls.azimuthAngle - first)).toBeLessThan(0.01);
    // шестая часть кадра по высоте: камера тяжёлая и на пол-оборота не уносит
    const turned = Math.abs(controls.azimuthAngle - start);
    expect(turned).toBeGreaterThan(0.2);
    expect(turned).toBeLessThan(0.6);
  });

  it("после щипка не доплывает дольше трети секунды", () => {
    const { controls, settle, wheel } = open();

    wheel({ deltaY: -40, ctrlKey: true, clientX: 400, clientY: 300 });
    for (let frame = 0; frame < 20; frame++) controls.update(1 / 60);
    const early = controls.distance;
    settle();

    expect(Math.abs(early - controls.distance)).toBeLessThan(controls.distance * 0.005);
  });

  it("щипок приближает расстоянием и не увеличивает подписи", () => {
    const { camera, controls, settle, wheel } = open();
    const before = controls.distance;

    wheel({ deltaY: -40, ctrlKey: true, clientX: 400, clientY: 300 });
    settle();

    expect(controls.distance).toBeLessThan(before * 0.95);
    expect(camera.zoom).toBe(1);
  });

  it.each([
    ["щипок", { deltaY: -60, ctrlKey: true }],
    ["колесо", { deltaY: -3, deltaMode: 1 }],
  ])("%s оставляет точку земли под курсором на месте", (_, init) => {
    const { camera, controls, settle, wheel } = open();
    settle();
    const before = under(camera, 560, 200);

    const distance = controls.distance;
    wheel({ ...init, clientX: 560, clientY: 200 });
    settle();

    expect(controls.distance).toBeLessThan(distance * 0.95);
    expect(under(camera, 560, 200).distanceTo(before)).toBeLessThan(0.2);
    expect(target(controls).y).toBeCloseTo(0);
  });

  it.each([
    ["щипка", { deltaY: -60, ctrlKey: true }],
    ["щелчка колеса", { deltaY: -3, deltaMode: 1 }],
  ])("после %s точка под курсором стоит в каждом кадре", (_, init) => {
    const { camera, controls, settle, wheel } = open();
    settle();
    const before = under(camera, 560, 200);

    wheel({ ...init, clientX: 560, clientY: 200 });
    const drift = Array.from({ length: 30 }, () => {
      controls.update(1 / 60);
      camera.updateMatrixWorld();
      return under(camera, 560, 200).distanceTo(before);
    });

    expect(Math.max(...drift)).toBeLessThan(0.3);
  });

  it("средняя кнопка держит точку под курсором в каждом кадре", () => {
    const { camera, controls, element, pointer, settle } = open();
    settle();
    const before = under(camera, 560, 200);
    const distance = controls.distance;

    pointer(element, "pointerdown", 560, 200, 4);
    pointer(document, "pointermove", 560, 160, 4);
    const drift = Array.from({ length: 30 }, () => {
      controls.update(1 / 60);
      camera.updateMatrixWorld();
      return under(camera, 560, 200).distanceTo(before);
    });
    pointer(document, "pointerup", 560, 160, 0);

    expect(controls.distance).not.toBeCloseTo(distance);
    expect(Math.max(...drift)).toBeLessThan(0.3);
  });

  it("колесо при зажатой кнопке приближает так же, а поворот после него не меняется", () => {
    const { controls, element, pointer, settle, wheel } = open();
    const before = controls.distance;

    pointer(element, "pointerdown", 400, 300);
    wheel({ deltaY: -30, deltaMode: 1, clientX: 400, clientY: 300 });
    settle();
    expect(before / controls.distance).toBeCloseTo(1.35, 1);

    const azimuth = controls.azimuthAngle;
    const distance = controls.distance;
    pointer(document, "pointermove", 450, 300);
    pointer(document, "pointerup", 450, 300, 0);
    settle();
    expect(controls.azimuthAngle).not.toBeCloseTo(azimuth);
    expect(controls.distance).toBeCloseTo(distance);
  });

  it("колесо вбок двигает город и на строках", () => {
    const { controls, settle, wheel } = open();
    const distance = controls.distance;

    wheel({ deltaX: 3, deltaMode: 1, clientX: 400, clientY: 300 });
    settle();

    expect(target(controls).length()).toBeGreaterThan(1);
    expect(controls.distance).toBeCloseTo(distance);
  });

  it("два пальца двигают по земле и не меняют дистанцию", () => {
    const { controls, settle, wheel } = open();
    const distance = controls.distance;

    wheel({ deltaX: 60, deltaY: 40, clientX: 400, clientY: 300 });
    settle();

    expect(target(controls).length()).toBeGreaterThan(1);
    expect(target(controls).y).toBeCloseTo(0);
    expect(controls.distance).toBeCloseTo(distance);
  });

  it.each<[string, (view: ReturnType<typeof open>) => void]>([
    ["кнопка «Дальше»", ({ controls }) => controls.drive(["zoomOut"], tap)],
    [
      "щипок на отдаление",
      ({ wheel }) => void wheel({ deltaY: 40, ctrlKey: true, clientX: 400, clientY: 300 }),
    ],
  ])("после расширения узкого кадра %s не приближает камеру", (_, zoomOut) => {
    const view = open();
    view.controls.limit(radius, 375 / 700);
    void view.controls.setLookAt(...homeView(radius, 375 / 700), 0, 0, 0, false);
    const before = view.controls.distance;

    view.controls.limit(radius, 1440 / 800);
    zoomOut(view);
    view.settle();

    expect(view.controls.distance).toBeGreaterThanOrEqual(before - 0.01);
  });

  it.each([
    ["щелчок колеса строками", { deltaY: -3, deltaMode: 1 }, 1.35],
    ["щелчок колеса страницами", { deltaY: -1, deltaMode: 2 }, 1.35],
    ["щипок на 40px", { deltaY: -40, ctrlKey: true }, 0.95 ** -4],
    ["колесо Chrome с Ctrl", { deltaY: -120, ctrlKey: true }, 1.35],
    ["колесо строками с Ctrl", { deltaY: -3, deltaMode: 1, ctrlKey: true }, 1.35],
  ])("%s приближает в нужное число раз", (_, init, times) => {
    const { controls, settle, wheel } = open();
    const before = controls.distance;

    wheel({ ...init, clientX: 400, clientY: 300 });
    settle();

    expect(before / controls.distance).toBeCloseTo(times, 1);
  });

  it("кнопки ведут камеру туда, куда показывают", () => {
    const ran = (action: Action, seconds = tap) => {
      const { camera, controls, settle } = open();
      settle();
      const before = { azimuth: controls.azimuthAngle, polar: controls.polarAngle };
      const eye = new THREE.Vector3();
      const ahead = camera.getWorldDirection(eye).setY(0).normalize().clone();
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
      const distance = controls.distance;
      controls.drive([action], seconds);
      settle();
      return {
        ahead: target(controls).dot(ahead),
        right: target(controls).dot(right),
        turn: controls.azimuthAngle - before.azimuth,
        tilt: controls.polarAngle - before.polar,
        closer: distance - controls.distance,
        polar: controls.polarAngle,
      };
    };

    expect(ran("forward").ahead).toBeGreaterThan(1);
    expect(ran("back").ahead).toBeLessThan(-1);
    expect(ran("right").right).toBeGreaterThan(1);
    expect(ran("left").right).toBeLessThan(-1);
    expect(ran("turnLeft").turn).toBeLessThan(-0.1);
    expect(ran("turnRight").turn).toBeGreaterThan(0.1);
    // вверх значит к виду сверху
    expect(ran("tiltUp").tilt).toBeLessThan(-0.05);
    expect(ran("tiltDown").tilt).toBeGreaterThan(0.05);
    expect(ran("zoomIn").closer).toBeGreaterThan(1);
    expect(ran("zoomOut").closer).toBeLessThan(-1);
    // к горизонту камера не опускается
    expect(ran("tiltDown", 100).polar).toBeCloseTo(1.2);
  });

  it("не уходит за город", () => {
    const { controls, settle } = open();

    controls.drive(["forward", "right"], 100);
    settle();

    expect(Math.abs(target(controls).x)).toBeLessThanOrEqual(radius * 0.65 + 0.01);
    expect(Math.abs(target(controls).z)).toBeLessThanOrEqual(radius * 0.65 + 0.01);
  });

  it("возвращается домой коротким путём, не отматывая обороты", () => {
    const { controls, settle } = open();
    const home = controls.azimuthAngle;
    void controls.rotate(Math.PI * 4 + 0.5, 0, false);

    controls.goHome(homeView(radius, 800 / 600));
    settle();

    expect(controls.azimuthAngle - home).toBeCloseTo(Math.PI * 4);
  });
});

describe("исходный вид", () => {
  it.each([375 / 535, 1, 1.15, 1.2, 1440 / 844, 21 / 9])(
    "при сторонах кадра %f весь город помещается",
    (aspect) => {
      const camera = new THREE.PerspectiveCamera(32, aspect, 1, 2000);
      camera.position.set(...homeView(radius, aspect));
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      const reach = Array.from({ length: 360 }, (_, degree) => {
        const angle = (degree / 180) * Math.PI;
        const edge = new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
        const { x, y } = edge.project(camera);
        return Math.max(Math.abs(x), Math.abs(y));
      });

      expect(Math.max(...reach)).toBeLessThanOrEqual(1);
    },
  );
});

describe("малый город и замер", () => {
  it("передняя плоскость растёт с расстоянием", () => {
    expect(nearFor(14)).toBe(1);
    expect(nearFor(500)).toBe(10);

    const { camera, controls, settle } = open(200);
    settle();

    expect(controls.distance).toBeGreaterThan(50);
    expect(camera.near).toBeCloseTo(nearFor(controls.distance));
    // без пересчёта проекции новая плоскость не действует
    const fresh = camera.clone();
    fresh.updateProjectionMatrix();
    expect(camera.projectionMatrix.elements).toEqual(fresh.projectionMatrix.elements);
  });

  it("у города радиусом 3 предел дальности не меньше ближнего", () => {
    const { controls, settle } = open(3);
    settle();

    expect(controls.maxDistance).toBeGreaterThanOrEqual(controls.minDistance);
    // камера стоит не ближе ближнего предела, то есть не внутри дома
    expect(controls.distance).toBeGreaterThanOrEqual(controls.minDistance - 0.01);
  });

  // по остановке выбираются подписи и окна: без неё первый показ остался бы без подписей
  it("сообщает об остановке после первого показа и после смены размера окна", () => {
    const { controls, settle } = open();
    let stops = 0;
    controls.addEventListener("sleep", () => stops++);

    settle();
    expect(stops).toBe(1);
    controls.limit(radius, 375 / 700);
    settle();
    expect(stops).toBe(2);
  });

  it("встаёт в заданное место сразу, без разгона", () => {
    const { controls } = open();

    controls.look(100, 1);

    expect(controls.distance).toBeCloseTo(100);
    expect(controls.azimuthAngle).toBeCloseTo(1);
  });
});

describe("удержание кнопок", () => {
  it("смена действия у зажатой клавиши продолжает удержание", () => {
    const holds = createHolds();
    holds.press("ArrowLeft", "left");
    holds.advance(tap * 2);

    // автоповтор той же клавиши ничего не меняет
    holds.press("ArrowLeft", "left");
    expect(holds.advance(0)).toEqual(["left"]);
    holds.press("ArrowLeft", "turnLeft");
    expect(holds.sources()).toEqual(["ArrowLeft"]);
    expect(holds.advance(0)).toEqual(["turnLeft"]);
    // клавиша уже отработала: отпускание ничего не добавляет, иначе город прыгает
    expect(holds.release("ArrowLeft")).toBeNull();
  });

  it("короткое нажатие добирает до одного шага", () => {
    const holds = createHolds();
    holds.press("KeyW", "forward");

    expect(holds.release("KeyW")).toEqual({ action: "forward", seconds: tap });
  });

  it("долгое удержание после отпускания ничего не добавляет", () => {
    const holds = createHolds();
    holds.press("KeyW", "forward");
    expect(holds.advance(tap * 2)).toEqual(["forward"]);

    expect(holds.release("KeyW")).toBeNull();
    expect(holds.advance(tap)).toEqual([]);
  });
});
