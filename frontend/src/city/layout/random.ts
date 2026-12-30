export type Random = () => number;

function hash(text: string) {
  let value = 2166136261;
  for (let index = 0; index < text.length; index++)
    value = Math.imul(value ^ text.charCodeAt(index), 16777619);
  return value >>> 0;
}

// зерно только из имён: один и тот же репозиторий всегда даёт один и тот же город
export function seeded(...parts: string[]): Random {
  let state = hash(parts.join("\u0000"));
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export const between = (random: Random, from: number, to: number) => from + random() * (to - from);
