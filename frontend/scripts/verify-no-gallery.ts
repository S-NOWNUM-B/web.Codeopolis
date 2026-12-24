import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const marker = "codeopolis-dev-gallery";
const root = join(import.meta.dirname, "..");
const dist = join(root, "dist");
const gallerySource = join(root, "src/pages/dev/DevGallery.tsx");

function fail(message: string): never {
  console.error(`verify:no-gallery: ${message}`);
  process.exit(1);
}

// без этой проверки переименование маркера сделало бы сторож всегда зелёным
if (!readFileSync(gallerySource, "utf8").includes(marker))
  fail(`в исходнике галереи нет маркера ${marker}`);
if (!existsSync(dist)) fail("нет dist/, сначала pnpm build");

const files = readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => join(entry.parentPath, entry.name));

if (!files.some((file) => file.endsWith(".js"))) fail("в dist/ нет JS, проверять нечего");

const leaked = files.filter((file) => readFileSync(file, "utf8").includes(marker));
if (leaked.length > 0) fail(`dev-галерея попала в сборку: ${leaked.join(", ")}`);

console.log(`verify:no-gallery: галереи в сборке нет, проверено файлов: ${files.length}`);
