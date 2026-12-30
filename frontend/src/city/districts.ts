import type { FileRecord } from "./history";

export interface District {
  // полный путь папки, у корня пустая строка
  path: string;
  label: string;
  // номера зданий
  members: number[];
}

// ниже этого числа файлов район теряется на карте, выше слишком велик для одного цвета
const smallest = 5;
const largest = 26;
const root = "Центр";
// столько папок сервер принимает у дерева HEAD; пути из истории без предела занимают гигабайт
const deepest = 32;

// порядок по кодам символов: локаль браузера не должна менять город
export const byCode = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

interface Folder {
  total: number;
  files: number[];
  folders: Map<string, Folder>;
}

type Group = Pick<District, "path" | "members">;

const emptyFolder = (): Folder => ({ total: 0, files: [], folders: new Map() });

// дерево строится за один проход: отбор по префиксу на каждом уровне квадратичен
function treeOf(records: FileRecord[]) {
  const top = emptyFolder();
  records.forEach(({ path }, building) => {
    let folder = top;
    folder.total++;
    // файл глубже предела числится в последней разрешённой папке
    for (const part of path.split("/", deepest + 1).slice(0, -1)) {
      let next = folder.folders.get(part);
      if (!next) folder.folders.set(part, (next = emptyFolder()));
      folder = next;
      folder.total++;
    }
    folder.files.push(building);
  });
  return top;
}

function gather(folder: Folder, into: number[]) {
  for (const file of folder.files) into.push(file);
  for (const child of folder.folders.values()) gather(child, into);
}

// rest приходит с файлами пропущенных уровней и копит остаток этого
function split(folder: Folder, path: string[], rest: number[]): Group[] {
  for (const file of folder.files) rest.push(file);

  // цепочка из единственной папки ничего не делит, спускаемся до развилки
  const [only] = folder.folders;
  if (only && folder.folders.size === 1 && rest.length < smallest)
    return split(only[1], [...path, only[0]], rest);

  const result: Group[] = [];
  for (const [name, child] of [...folder.folders].sort(([a], [b]) => byCode(a, b))) {
    if (child.total < smallest) gather(child, rest);
    else if (child.total > largest)
      // не через push(...): длинный список не помещается в аргументы вызова
      for (const group of split(child, [...path, name], [])) result.push(group);
    else {
      const members: number[] = [];
      gather(child, members);
      result.push({ path: [...path, name].join("/"), members });
    }
  }
  // остаток папки и мелкие соседи подписаны самой папкой
  if (rest.length > 0) result.push({ path: path.join("/"), members: rest });
  return result;
}

// путь вглубь пакетов нечитаем на подписи, хватает начала и конца
function shorten(path: string) {
  if (!path) return root;
  // папка с тем же именем, что у остатка корня, отличается косой чертой
  if (path === root) return `${root}/`;
  const parts = path.split("/");
  return parts.length > 3 ? `${parts[0]}/…/${parts.slice(-2).join("/")}` : path;
}

export function districtsOf(records: FileRecord[]): District[] {
  const groups = split(treeOf(records), [], []);
  const uses = new Map<string, number>();
  for (const { path } of groups) uses.set(shorten(path), (uses.get(shorten(path)) ?? 0) + 1);
  const pathOf = (building: number) => records[building]?.path ?? "";

  return groups.map(({ path, members }) => ({
    path,
    label: uses.get(shorten(path)) === 1 ? shorten(path) : path,
    members: members.sort((a, b) => byCode(pathOf(a), pathOf(b)) || a - b),
  }));
}
