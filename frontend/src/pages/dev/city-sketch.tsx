export type HouseState = "steady" | "recent" | "new" | "removed";

export interface House {
  column: number;
  row: number;
  floors: number;
  state: HouseState;
}

const half = 26;
const depth = 13;
const floor = 16;
const roof = 16;

function points(...pairs: Array<[number, number]>) {
  return pairs.map((pair) => pair.join(",")).join(" ");
}

function Building({ column, row, floors, state }: House) {
  const x = (column - row) * (half + 6);
  const y = (column + row) * (depth + 3);
  const h = floors * floor;
  const left: [number, number] = [x - half, y];
  const front: [number, number] = [x, y + depth];
  const right: [number, number] = [x + half, y];
  const back: [number, number] = [x, y - depth];
  const up = ([px, py]: [number, number]): [number, number] => [px, py - h];
  const peak: [number, number] = [x, y - h - roof];

  if (state === "removed")
    return (
      <polygon
        points={points(left, front, right, back)}
        className="fill-none stroke-muted [stroke-dasharray:4_4]"
      />
    );

  if (state === "new")
    return (
      <g className="fill-none stroke-muted">
        <polygon points={points(left, front, right, back)} />
        <polygon points={points(up(left), up(front), up(right), up(back))} />
        {[left, front, right].map((corner) => (
          <line
            key={corner.join()}
            x1={corner[0]}
            y1={corner[1]}
            x2={corner[0]}
            y2={corner[1] - h}
          />
        ))}
        <line x1={left[0]} y1={left[1]} x2={front[0]} y2={front[1] - h} />
      </g>
    );

  return (
    <g>
      <polygon points={points(left, front, up(front), up(left))} className="fill-accent" />
      <polygon points={points(front, right, up(right), up(front))} className="fill-accent-edge" />
      <polygon points={points(up(left), up(front), peak)} className="fill-on-brand opacity-80" />
      <polygon points={points(up(front), up(right), peak)} className="fill-on-brand" />
      {state === "recent" &&
        Array.from({ length: floors }, (_, level) => (
          <rect
            key={level}
            x={x - half * 0.65}
            y={y - h + level * floor + 7}
            width="6"
            height="8"
            className="fill-window"
          />
        ))}
    </g>
  );
}

export function CitySketch({ houses, label }: { houses: House[]; label: string }) {
  const columns = Math.max(...houses.map((house) => house.column)) + 1;
  const rows = Math.max(...houses.map((house) => house.row)) + 1;
  const tallest = Math.max(...houses.map((house) => house.floors)) * floor + roof;
  const minX = -rows * (half + 6);
  const width = (columns + rows) * (half + 6);
  const minY = -tallest - depth;
  const height = (columns + rows) * (depth + 3) + tallest + depth;

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`${minX} ${minY} ${width} ${height}`}
      className="h-auto w-full"
    >
      {[...houses]
        .sort((a, b) => a.column + a.row - (b.column + b.row))
        .map((house) => (
          <Building key={`${house.column}-${house.row}`} {...house} />
        ))}
    </svg>
  );
}
