import type { District } from "./districts";
import type { FileRecord } from "./history";
import { kindOf, type Kind } from "./kinds";

export interface Footprint {
  building: number;
  district: number;
  path: string;
  kind: Kind;
  major: boolean;
  side: number;
}

// из зданий с одним путём особым может стать только одно: стоящее, иначе с большим номером
function candidatesOf(records: FileRecord[]) {
  const byPath = new Map<string, FileRecord>();
  for (const record of records) {
    // записи идут по номерам, поэтому при равном состоянии остаётся большее
    if (record.standing || !byPath.get(record.path)?.standing) byPath.set(record.path, record);
  }
  return new Set(byPath.values());
}

// капитолий один на город, прочие особые виды по одному на район
function majorsOf(records: FileRecord[], districts: District[]) {
  const candidates = candidatesOf(records);
  const majors = new Set<number>();
  for (const { members } of districts) {
    const best = new Map<Kind, FileRecord>();
    for (const member of members) {
      const record = records[member];
      if (!record || !candidates.has(record)) continue;
      if (record.path === "README.md") majors.add(member);
      const kind = kindOf(record.path);
      if (kind === "house" || kind === "capitol") continue;
      // участники идут по пути, поэтому при равенстве строк остаётся первый
      const top = best.get(kind);
      if (!top || record.lines > top.lines) best.set(kind, record);
    }
    for (const { building } of best.values()) majors.add(building);
  }
  return majors;
}

export function footprintsOf(records: FileRecord[], districts: District[]): Footprint[] {
  const majors = majorsOf(records, districts);
  const districtOf = new Map(
    districts.flatMap(({ members }, district) => members.map((member) => [member, district])),
  );

  return records.map(({ building, path, lines }) => {
    const kind = kindOf(path);
    const major = majors.has(building);
    const small = Math.min(3.8, 1.5 + Math.sqrt(Math.max(lines, 1)) * 0.11);
    const side = major ? (kind === "capitol" ? 6.4 : 4.8) : small;
    return { building, district: districtOf.get(building) ?? 0, path, kind, major, side };
  });
}
