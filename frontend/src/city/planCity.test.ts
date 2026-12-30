// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { districtsOf } from "./districts";
import { cityOf, file, folder, gone, randomCity, repoCity, spread, synthetic } from "./fixtures";
import { footprintsOf } from "./footprints";
import { recordsOf, stateAt, type City } from "./history";
import { layoutBlocks } from "./layout/blocks";
import type { Plan, Plot } from "./layout/plan";
import { extent, type Point } from "./layout/polygon";
import { hull } from "./layout/roads";
import { planCity } from "./planCity";

// на столько угол участка может выйти за ломаную квартала: ломаные изогнуты с разным шагом
const slack = 0.05;

const sides = (polygon: Point[]) =>
  polygon.map((from, index): [Point, Point] => [
    from,
    polygon[(index + 1) % polygon.length] ?? from,
  ]);

const inside = ([x, z]: Point, polygon: Point[]) =>
  sides(polygon).filter(
    ([[ax, az], [bx, bz]]) => az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax),
  ).length %
    2 ===
  1;

// расстояние до отрезка
function away([x, z]: Point, [ax, az]: Point, [bx, bz]: Point) {
  const size = (bx - ax) ** 2 + (bz - az) ** 2;
  const t = size
    ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / size))
    : 0;
  return Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t);
}

const turn = ([ax, az]: Point, [bx, bz]: Point, [x, z]: Point) =>
  Math.sign((bx - ax) * (z - az) - (bz - az) * (x - ax));

const corners = ({ x, z, width, depth, angle }: Plot): Point[] =>
  [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([a = 0, b = 0]) => [
    x + (a * width * Math.cos(angle) - b * depth * Math.sin(angle)) / 2,
    z + (a * width * Math.sin(angle) + b * depth * Math.cos(angle)) / 2,
  ]);

// выпуклые фигуры пересекаются, если ни по одной нормали их проекции не расходятся
const overlap = (a: Point[], b: Point[]) =>
  [...sides(a), ...sides(b)].every(([[x1, z1], [x2, z2]]) => {
    const project = (shape: Point[]) => shape.map(([x, z]) => x * (z2 - z1) + z * (x1 - x2));
    const first = project(a);
    const second = project(b);
    return (
      Math.max(...first) > Math.min(...second) + 1e-9 &&
      Math.max(...second) > Math.min(...first) + 1e-9
    );
  });

function clashes(plots: Plot[]) {
  const boxes = plots
    .map((plot) => ({ plot, shape: corners(plot), reach: Math.hypot(plot.width, plot.depth) / 2 }))
    .sort((a, b) => a.plot.x - b.plot.x);
  const widest = Math.max(0, ...boxes.map(({ reach }) => reach));
  const found: string[] = [];
  boxes.forEach((a, index) => {
    for (let next = index + 1; next < boxes.length; next++) {
      const b = boxes[next];
      // дальше по оси x участки уже не достают друг до друга
      if (!b || b.plot.x - a.plot.x > a.reach + widest) break;
      if (overlap(a.shape, b.shape)) found.push(`${a.plot.path} и ${b.plot.path} пересекаются`);
    }
  });
  return found;
}

function strays({ plots, surfaces }: Plan) {
  const blocks = surfaces
    .filter(({ ground }) => ground === "block")
    .map(({ points, district }) => {
      const xs = points.map(([x]) => x);
      const zs = points.map(([, z]) => z);
      return {
        points,
        district,
        x: [Math.min(...xs) - slack, Math.max(...xs) + slack] as const,
        z: [Math.min(...zs) - slack, Math.max(...zs) + slack] as const,
      };
    });
  return plots
    .filter((plot) => {
      const shape = corners(plot);
      return !blocks.some(
        ({ points, district, x, z }) =>
          district === plot.district &&
          shape.every(([px, pz]) => px >= x[0] && px <= x[1] && pz >= z[0] && pz <= z[1]) &&
          shape.every(
            (point) =>
              inside(point, points) || sides(points).some(([a, b]) => away(point, a, b) <= slack),
          ),
      );
    })
    .map(({ path }) => `${path} выходит из своего квартала`);
}

const numbers = ({ radius, surfaces, roads, trees, labels, plots }: Plan) => [
  radius,
  ...surfaces.flatMap(({ points }) => points.flat()),
  ...roads.flatMap(({ points }) => points.flat()),
  ...trees.flatMap(({ x, z, size }) => [x, z, size]),
  ...labels.flatMap(({ x, z }) => [x, z]),
  ...plots.flatMap(({ x, z, width, depth, angle }) => [x, z, width, depth, angle]),
];

// участок на каждое здание по порядку номеров, стороны не меньше 1
function missing(city: City, { plots }: Plan) {
  const found = plots
    .filter(({ width, depth }) => !(width >= 1 && depth >= 1))
    .map(({ path, width, depth }) => `${path}: стороны ${width} и ${depth}`);
  if (plots.length !== city.buildings.length || plots.some(({ building }, i) => building !== i))
    found.push(`участков ${plots.length} на ${city.buildings.length} зданий`);
  return found;
}

// нарушения правил участков; пустой список значит, что город разложен верно
const faults = (city: City, plan: Plan) => [
  ...missing(city, plan),
  ...clashes(plan.plots),
  ...strays(plan),
  ...(numbers(plan).every(Number.isFinite) ? [] : ["в плане есть не числа"]),
];

const mixed = cityOf([
  ...folder("src", 6),
  gone("src/old.ts"),
  { paths: [[0, "src/never.ts"]], events: [] },
  { paths: [], events: [] },
  file("src/twice.ts"),
  gone("src/twice.ts"),
  gone("src/twice.ts", 500),
  ...folder("мои заметки", 5),
]);

const allGone = cityOf([
  gone("README.md", 40),
  ...Array.from({ length: 8 }, (_, index) => gone(`src/f${index}.ts`)),
]);

describe.each<[string, City]>([
  ["один дом", cityOf([file("a.ts")])],
  ["один README.md", cityOf([file("README.md", 60)])],
  ["два дома", cityOf(folder("", 2))],
  ["три дома", cityOf(folder("", 3))],
  ["корень и две папки по 10", cityOf([file("a.ts"), ...folder("b", 10), ...folder("c", 10)])],
  ["корень и две папки по 26", cityOf([file("a.ts"), ...folder("b", 26), ...folder("c", 26)])],
  [
    "корень и двадцать папок по 26",
    cityOf([
      file("a.ts"),
      ...Array.from({ length: 20 }, (_, index) => folder(`m${index}`, 26)).flat(),
    ]),
  ],
  ["крупный капитолий рядом с домиком", cityOf([file("README.md", 2000), file("a.ts", 5)])],
  ["этот репозиторий", repoCity],
  ["все здания снесены", allGone],
  ["стоящие, снесённые, без событий и трое на одном пути", mixed],
  ["600 файлов", synthetic(600)],
  ["3 000 файлов", synthetic(3000)],
])("участки: %s", (_, city) => {
  it("есть у каждого здания, не пересекаются и лежат в своих кварталах", () => {
    expect(faults(city, planCity(city, "owner/codeopolis"))).toEqual([]);
  });
});

describe("участки на случайных городах", () => {
  it("раскладывает 300 городов без нарушений", { timeout: 60_000 }, () => {
    const broken = Array.from({ length: 300 }, (_, index) => {
      const city = randomCity(`case${index}`);
      try {
        return faults(city, planCity(city, `owner/repo${index}`)).map((f) => `case${index}: ${f}`);
      } catch (error) {
        return [`case${index}: ${String(error)}`];
      }
    }).flat();

    expect(broken).toEqual([]);
  });

  it.each([
    ["в одной папке", 1],
    ["в 1 000 папок", 1000],
  ])("раскладывает 50 000 файлов %s", { timeout: 30_000 }, (_, folders) => {
    const city = spread(50_000, folders);

    expect(missing(city, planCity(city, "owner/huge"))).toEqual([]);
  });

  it("раскладывает 150 000 зданий с одним путём и огромным парком", { timeout: 30_000 }, () => {
    const city = cityOf(Array.from({ length: 150_000 }, () => file("a.ts", 1000)));

    expect(planCity(city, "owner/one").plots).toHaveLength(150_000);
  });

  // дороги считаются по соседним узлам: перебор всех узлов занимал здесь около десяти секунд
  it("раскладывает 10 000 файлов в 2 000 папок быстрее 6 с", { timeout: 60_000 }, () => {
    const city = spread(10_000, 2000);
    const started = performance.now();
    const plan = planCity(city, "owner/fives");

    expect(performance.now() - started).toBeLessThan(6000);
    expect(plan.plots).toHaveLength(10_000);
  });
});

describe("особые города", () => {
  it("без зданий даёт пустой план с радиусом 0", () => {
    expect(planCity(cityOf([]), "owner/empty")).toEqual({
      surfaces: [],
      roads: [],
      junctions: [],
      plots: [],
      trees: [],
      labels: [],
      radius: 0,
    });
  });

  it("оставляет участки снесённым зданиям", () => {
    const { plots } = planCity(allGone, "owner/gone");

    expect(plots).toHaveLength(allGone.buildings.length);
    expect(
      plots.map(({ building }) => {
        const history = allGone.buildings[building];
        return history && stateAt(history, 1).status;
      }),
    ).toEqual(plots.map(() => "demolished"));
  });

  it("подписывает районы уникально, в том числе зеркальные папки", () => {
    const city = cityOf([
      file("README.md"),
      ...folder("src/main/kotlin/a/api", 30),
      ...folder("src/test/kotlin/a/api", 30),
    ]);
    const texts = planCity(city, "owner/mirror").labels.map(({ text }) => text);

    expect(texts.sort()).toEqual(["src", "src/main/kotlin/a/api", "src/test/kotlin/a/api"]);
  });
});

describe("числа раскладки", () => {
  // радиус города, которому хватило первой попытки, по сумме весов районов
  const radiusOf = (weight: number) => Math.sqrt((weight * 1.45) / Math.PI) * 1.2 + 2.6;

  // наименьшая ширина выпуклой оболочки, по нормали к одной из её сторон
  const narrowest = (points: Point[]) => {
    const outline = hull(points);
    return Math.min(
      ...sides(outline).map(([[ax, az], [bx, bz]]) =>
        extent(outline, Math.atan2(bz - az, bx - ax) + Math.PI / 2),
      ),
    );
  };

  it("отводит даже одному дому район с весом 80", () => {
    expect(planCity(cityOf([file("a.ts")]), "owner/one").radius).toBeCloseTo(radiusOf(80));
  });

  it("даёт крупному капитолию надбавки, а домикам рядом не меньше 0,3 его участка", () => {
    const city = cityOf([file("README.md", 3000), file("a.ts", 1), file("b.ts", 1)]);
    const capitol = (6.4 + 0.75) ** 2 * 1.5 * 1.3;

    expect(planCity(city, "owner/capitol").radius).toBeCloseTo(radiusOf(capitol * 1.6));
  });

  it("разбивает парк в каждом районе от 5 файлов и только в нём", () => {
    const city = cityOf([...folder("", 4), ...folder("b", 5), ...folder("c", 12)]);
    const { plots, surfaces } = planCity(city, "owner/parks");
    const parks = surfaces.filter(({ ground }) => ground === "park").map((park) => park.district);
    const sizes = [0, 1, 2].map(
      (district) => plots.filter((plot) => plot.district === district).length,
    );

    expect(sizes).toEqual([5, 12, 4]);
    expect(parks.map(Number).sort((a, b) => a - b)).toEqual([0, 1]);
  });

  it("ставит каждому району одну подпись над его кварталами", () => {
    const { labels, surfaces } = planCity(synthetic(600), "owner/labels");
    const districts = new Set(surfaces.flatMap(({ district }) => district ?? []));

    expect(labels.map(({ district }) => district).sort((a, b) => a - b)).toEqual(
      [...districts].sort((a, b) => a - b),
    );
    const astray = labels.filter(({ x, z, district }) => {
      const own = surfaces.filter((surface) => surface.district === district);
      const points = own.flatMap((surface) => surface.points);
      const xs = points.map(([px]) => px);
      const zs = points.map(([, pz]) => pz);
      return !(
        x > Math.min(...xs) &&
        x < Math.max(...xs) &&
        z > Math.min(...zs) &&
        z < Math.max(...zs)
      );
    });
    expect(astray).toEqual([]);
  });

  // камера мока отходит на радиус плана, а тени покрывают 1,3 радиуса
  it.each<[string, City]>([
    ["один дом", cityOf([file("a.ts")])],
    ["этот репозиторий", repoCity],
    ["3 000 файлов", synthetic(3000)],
  ])("укладывает весь план в 1,3 радиуса: %s", (_, city) => {
    const { radius, surfaces, plots, trees, labels } = planCity(city, "owner/reach");
    const points: Point[] = [
      ...surfaces.flatMap((surface) => surface.points),
      ...[...plots, ...trees, ...labels].map(({ x, z }): Point => [x, z]),
    ];

    expect(Math.max(...points.map(([x, z]) => Math.hypot(x, z)))).toBeLessThan(radius * 1.3);
  });

  // без запаса глубины крошечный район становится щелью, и растёт из-за неё весь город
  it("не раздувает город из-за крошечного района рядом с огромным", () => {
    const uneven = cityOf([...folder("huge", 2000), ...folder("tiny", 5)]);
    const single = cityOf(folder("huge", 2005));

    expect(planCity(uneven, "owner/uneven").radius).toBeLessThan(
      planCity(single, "owner/uneven").radius * 1.05,
    );
  });

  it.each<[string, City]>([
    ["этот репозиторий", repoCity],
    ["600 файлов", synthetic(600)],
  ])("не режет кварталы и парки в щели уже 2: %s", (_, city) => {
    const blocks = planCity(city, "owner/repo").surfaces.filter(({ ground }) => ground !== "base");

    expect(Math.min(...blocks.map(({ points }) => narrowest(points)))).toBeGreaterThan(2);
  });

  it("не сплющивает домики рядом с крупными зданиями", () => {
    const majors = ["README.md", "src/a.test.ts", "src/logo.png", "src/x.md"];
    const city = cityOf([...majors.map((path) => file(path, 3000)), ...folder("src", 5)]);
    const { plots } = planCity(city, "owner/c10");

    expect(Math.min(...plots.flatMap(({ width, depth }) => [width, depth]))).toBeGreaterThan(1.4);
  });
});

describe("отказы раскладки", () => {
  const records = recordsOf(cityOf(folder("src", 2)));
  const districts = districtsOf(records);
  const footprints = footprintsOf(records, districts);

  it("не пропускает молча здание, которого нет ни в одном районе", () => {
    const partial = districts.map((district) => ({
      ...district,
      members: district.members.slice(1),
    }));

    expect(() => layoutBlocks(partial, footprints, "owner/repo")).toThrow("не всем зданиям");
  });

  it("после всех попыток сообщает, что город не разложился", () => {
    const broken = footprints.map((footprint) => ({ ...footprint, side: Number.NaN }));

    expect(() => layoutBlocks(districts, broken, "owner/repo")).toThrow("город не разложился");
  });
});

describe.each<[string, City]>([
  ["этот репозиторий", repoCity],
  ["одна папка", cityOf(folder("src", 40))],
  ["600 файлов", synthetic(600)],
  ["3 000 файлов", synthetic(3000)],
  ...Array.from({ length: 20 }, (_, index): [string, City] => [
    `случайный город ${index}`,
    randomCity(`road${index}`),
  ]),
])("дороги: %s", (name, city) => {
  const plan = planCity(city, `owner/${name}`);
  const roads = plan.roads.map((road) => ({
    half: road.width / 2,
    points: road.points.map(([x, , z]): Point => [x, z]),
  }));
  const ends = roads.map(({ points }) => [points[0], points.at(-1)].map((p) => p?.join()));

  it("не имеет висящих концов и связна", () => {
    expect(roads.length).toBeGreaterThan(0);
    const count = new Map<string | undefined, number>();
    for (const end of ends.flat()) count.set(end, (count.get(end) ?? 0) + 1);
    expect([...count.values()].filter((value) => value < 2)).toEqual([]);

    const reached = new Set(ends[0]);
    for (let size = 0; size !== reached.size;) {
      size = reached.size;
      for (const [a, b] of ends)
        if (reached.has(a) || reached.has(b)) {
          reached.add(a);
          reached.add(b);
        }
    }
    expect(reached.size).toBe(count.size);
  });

  it("лежит на одном уровне и внутри контура", () => {
    const base = plan.surfaces.find((surface) => surface.ground === "base")?.points ?? [];
    expect(new Set(plan.roads.flatMap((road) => road.points.map(([, y]) => y))).size).toBe(1);
    const outside = roads.flatMap(({ points, half }) =>
      points.filter(
        (point) => !inside(point, base) || sides(base).some(([a, b]) => away(point, a, b) < half),
      ),
    );
    expect(outside).toEqual([]);
  });

  it("пересекается только на перекрёстках", () => {
    expect(roads.length).toBeGreaterThan(0);
    const parts = roads.flatMap(({ points }, road) =>
      points.slice(1).map((to, index) => ({ road, from: points[index] ?? to, to })),
    );
    const crossed = parts.filter((a, index) =>
      parts
        .slice(index + 1)
        .some(
          (b) =>
            a.road !== b.road &&
            turn(a.from, a.to, b.from) * turn(a.from, a.to, b.to) < 0 &&
            turn(b.from, b.to, a.from) * turn(b.from, b.to, a.to) < 0,
        ),
    );
    expect(crossed).toEqual([]);
  });

  it("не заезжает в кварталы", () => {
    const blocks = plan.surfaces.filter((surface) => surface.ground !== "base");
    expect(blocks.length).toBeGreaterThan(0);
    const boxes = blocks.map(({ points }) => ({
      points,
      x: [Math.min(...points.map((p) => p[0])), Math.max(...points.map((p) => p[0]))] as const,
      z: [Math.min(...points.map((p) => p[1])), Math.max(...points.map((p) => p[1]))] as const,
    }));
    const covered = roads.flatMap(({ points, half }) =>
      points.filter(([x, z]) =>
        boxes.some(
          (block) =>
            x > block.x[0] - half &&
            x < block.x[1] + half &&
            z > block.z[0] - half &&
            z < block.z[1] + half &&
            (inside([x, z], block.points) ||
              sides(block.points).some(([a, b]) => away([x, z], a, b) < half)),
        ),
      ),
    );
    expect(covered).toEqual([]);
  });
});

// отпечаток слоя вместо тысяч чисел; округление до сотых убирает зависимость от последних знаков
function print(layer: unknown[]) {
  const text = JSON.stringify(layer, (_, value: unknown) =>
    typeof value === "number" ? Math.round(value * 100) : value,
  );
  // FNV-1a
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index++)
    hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193);
  return `${layer.length}:${(hash >>> 0).toString(16)}`;
}

const fingerprint = ({ radius, plots, roads, surfaces, trees, labels, junctions }: Plan) => ({
  radius: Math.round(radius * 100) / 100,
  plots: print(plots),
  roads: print(roads),
  surfaces: print(surfaces),
  trees: print(trees),
  labels: print(labels),
  junctions: print(junctions),
});

// эталон меняют только вместе с осознанным изменением вида: расхождение значит, что у всех
// репозиториев поедет город. По слою видно, что именно изменилось
describe("эталонный план", () => {
  // дома по одной строке в папках по 6: участки тесны, поэтому город растёт и не с первой попытки
  const cramped = cityOf(
    Array.from({ length: 300 }, (_, index) => file(`m${Math.floor(index / 6)}/f${index}.ts`, 1)),
  );

  it.each<[string, City, string, ReturnType<typeof fingerprint>]>([
    [
      "этот репозиторий",
      repoCity,
      "owner/codeopolis",
      {
        radius: 46.86,
        plots: "150:3e5b741c",
        roads: "40:eefd3c25",
        surfaces: "47:b16352bc",
        trees: "161:b6eb3fce",
        labels: "11:a434562a",
        junctions: "30:e3f6134c",
      },
    ],
    [
      "300 тесных домов",
      cramped,
      "owner407/repo407",
      {
        radius: 82.08,
        plots: "300:f2e6eb68",
        roads: "148:2a33ff18",
        surfaces: "136:ff76b039",
        trees: "724:6dc69cd0",
        labels: "50:e5ea243a",
        junctions: "99:98970715",
      },
    ],
  ])("не меняется: %s", (_, city, name, expected) => {
    expect(fingerprint(planCity(city, name))).toEqual(expected);
  });
});

describe("повторяемость", () => {
  const contour = (name: string) =>
    planCity(repoCity, name).surfaces.find(({ ground }) => ground === "base")?.points;

  it("даёт один и тот же план на одном входе", () => {
    const plan = planCity(repoCity, "owner/repo");

    expect(plan.plots).toHaveLength(repoCity.buildings.length);
    expect(planCity(repoCity, "owner/repo")).toEqual(plan);
  });

  it("не различает регистр имени репозитория", () => {
    expect(planCity(repoCity, "Owner/Repo")).toEqual(planCity(repoCity, "owner/repo"));
  });

  it("у другого репозитория другой контур", () => {
    expect(contour("owner/other")).not.toEqual(contour("owner/repo"));
  });

  it("раскладывает 3 000 файлов быстрее 2 с", () => {
    const city = synthetic(3000);
    const started = performance.now();
    const plan = planCity(city, "owner/large");

    expect(performance.now() - started).toBeLessThan(2000);
    expect(plan.plots).toHaveLength(3000);
  });
});
