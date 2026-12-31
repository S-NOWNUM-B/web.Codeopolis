import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const marker = "codeopolis-dev-gallery";
// строка из three: в минифицированной сборке она остаётся
const heavy = "THREE.WebGLRenderer";
const root = join(import.meta.dirname, "..");
const dist = join(root, "dist");
const markerSource = join(root, "src/pages/dev/marker.ts");

function fail(message: string): never {
  console.error(`verify:no-gallery: ${message}`);
  process.exit(1);
}

// без этой проверки переименование маркера сделало бы сторож всегда зелёным
if (!readFileSync(markerSource, "utf8").includes(marker))
  fail(`в ${markerSource} нет маркера ${marker}`);
if (!existsSync(dist)) fail("нет dist/, сначала pnpm build");

const files = readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => join(entry.parentPath, entry.name));

if (!files.some((file) => file.endsWith(".js"))) fail("в dist/ нет JS, проверять нечего");

const leaked = files.filter((file) => readFileSync(file, "utf8").includes(marker));
if (leaked.length > 0) fail(`dev-галерея попала в сборку: ${leaked.join(", ")}`);

// всё, что браузер берёт сразу: точка входа и её modulepreload
const html = readFileSync(join(dist, "index.html"), "utf8");
const first = [...html.matchAll(/(?:src|href)="\/([^"]+\.js)"/g)].map(([, path = ""]) =>
  join(dist, path),
);
if (first.length === 0) fail("в dist/index.html не найден ни один кусок JS");

const carriers = files.filter(
  (file) => file.endsWith(".js") && readFileSync(file, "utf8").includes(heavy),
);
// без этой проверки новая версия three сделала бы сторож всегда зелёным
if (carriers.length === 0) fail(`строки ${heavy} нет ни в одном куске, искать нечего`);
const early = carriers.filter((file) => first.includes(file));
if (early.length > 0) fail(`three попал в первый кусок: ${early.join(", ")}`);

console.log(
  `verify:no-gallery: галереи в сборке нет, three вне первого куска, проверено файлов: ${files.length}`,
);
