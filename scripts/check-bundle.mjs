import { readFileSync, existsSync } from "node:fs";
import { gzipSync } from "node:zlib";
import path from "node:path";

/**
 * Initial-load budget.
 *
 * Only chunks reachable through static imports from the entry script count.
 * Route chunks and the watch-only ArtPlayer/HLS chunks are loaded on demand and
 * are intentionally excluded from this budget.
 */
const BUDGET_GZIP_BYTES = 240 * 1024;
const DIST = path.resolve("dist");
const indexHtml = path.join(DIST, "index.html");

if (!existsSync(indexHtml)) {
  console.error("bundle budget: dist/index.html not found. Run `vite build` first.");
  process.exit(1);
}

const html = readFileSync(indexHtml, "utf8");
const entryMatch = html.match(/src="\/?(assets\/[^"]+\.js)"/);
if (!entryMatch) {
  console.error("bundle budget: could not find the entry script in dist/index.html.");
  process.exit(1);
}

const seen = new Set();
const queue = [entryMatch[1]];
const initial = [];

while (queue.length > 0) {
  const relative = queue.shift();
  if (!relative || seen.has(relative)) continue;
  seen.add(relative);

  const file = path.join(DIST, relative);
  if (!existsSync(file)) continue;

  const source = readFileSync(file);
  const text = source.toString("utf8");
  initial.push({ relative, bytes: source.byteLength, gzip: gzipSync(source).byteLength });

  // Follow static imports only; dynamic imports stay lazy.
  for (const match of text.matchAll(/\bfrom\s*["'](\.\/[^"']+)["']/g)) {
    queue.push(path.posix.normalize(path.posix.join(path.posix.dirname(relative), match[1])));
  }
  for (const match of text.matchAll(/\bimport\s*["'](\.\/[^"']+)["']/g)) {
    queue.push(path.posix.normalize(path.posix.join(path.posix.dirname(relative), match[1])));
  }
}

const totalGzip = initial.reduce((sum, item) => sum + item.gzip, 0);
const totalMin = initial.reduce((sum, item) => sum + item.bytes, 0);

for (const item of initial.sort((a, b) => b.gzip - a.gzip)) {
  console.log(
    `  ${item.relative.padEnd(38)} ${(item.bytes / 1024).toFixed(1).padStart(7)} KB  ` +
      `${(item.gzip / 1024).toFixed(1).padStart(6)} KB gzip`
  );
}

console.log(
  `\nInitial JS: ${(totalMin / 1024).toFixed(1)} KB minified / ` +
    `${(totalGzip / 1024).toFixed(1)} KB gzip (budget ${(BUDGET_GZIP_BYTES / 1024).toFixed(0)} KB gzip)`
);

if (totalGzip > BUDGET_GZIP_BYTES) {
  console.error("bundle budget: FAILED. Reduce the initial bundle or move code behind a lazy route.");
  process.exit(1);
}

console.log("bundle budget: OK");
