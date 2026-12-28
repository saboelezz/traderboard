#!/usr/bin/env node
// The works behind the strategies customers can choose (trader-behavior/src/lib/strategies.ts): strategies.json, written by hand.
// build.mjs adds them to the library; to add them to the library as it is, without searching again:
//
//   node scripts/research-library/strategies.mjs

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const { works, links } = JSON.parse(readFileSync(join(here, "strategies.json"), "utf8"));

/** Some journals give the registry their authors in capitals: "JOSHUA D. COVAL" is Joshua D. Coval. Initials, "III" and one-word names stay. */
const named = name => (name.includes(" ") ? name.replace(/(?<!\p{L})\p{Lu}{3,}(?!\p{L})|(?<=^[^\p{Ll}]* )\p{Lu}{2}$/gu, w => (/^[IVX]+$/.test(w) ? w : w[0] + w.slice(1).toLowerCase())) : name);

/** `items` with the strategies' own works, and with the strategies named on the works that were already there. Safe to run again. */
export function withStrategies(items) {
  const own = new Set(works.map(w => w.id));
  for (const id of Object.keys(links)) if (!items.some(i => i.id === id)) throw new Error(`strategies.json names a work the library does not have: ${id}`);
  return [
    ...items.filter(i => !own.has(i.id)).map(i => (links[i.id] ? { ...i, ...links[i.id], core: i.core || !!links[i.id].found } : i)),
    ...works.map(w => ({ ...w, stream: "strategies", topic: `st_${w.strategies[0]}`, core: true })),
  ].map(i => ({ ...i, authors: i.authors.map(named) })).sort((a, b) => (b.core - a.core) || (b.cited - a.cited));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = join(here, "../../artifacts/api-server/src/lib/research-library.json"), lib = JSON.parse(readFileSync(file, "utf8"));
  const items = withStrategies(lib.items);
  writeFileSync(file, JSON.stringify({ ...lib, items }) + "\n");
  console.log(`${items.length} works, ${items.filter(i => i.strategies).length} about strategies`);
}
