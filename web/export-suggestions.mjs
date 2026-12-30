// Only package names from the public documentation catalog. No article content or URLs.
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
const catalog = new URL("../mesh/data/catalog.gz", import.meta.url);
const groups = new Map();
for (const [source, title] of JSON.parse(gunzipSync(readFileSync(catalog)))) {
  const name = title.trim().replace(/\s+/g, " ");
  if (!name || name.length + source.length + 1 > 180) continue;
  if (!groups.has(source)) groups.set(source, new Set());
  groups.get(source).add(name);
}
const names = Object.fromEntries(
  [...groups].map(([source, titles]) => [
    source,
    [...titles].sort((a, b) => a.length - b.length),
  ]),
);
writeFileSync(
  new URL("public/doc-names.json", import.meta.url),
  JSON.stringify(names),
);
