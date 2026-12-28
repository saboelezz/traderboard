import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { bannerOf, withShareAddress } from "./share-link.ts";

const site = new URL("../../../trader-behavior/", import.meta.url), html = fs.readFileSync(new URL("index.html", site), "utf8");
const shown = (host: string | undefined, banner?: string) => ["og:image", "og:title"].map(k => withShareAddress(html, host, banner).match(new RegExp(`${k}" content="([^"]+)"`))?.[1]);

test("a shared link shows the banner it names, and the usual one otherwise", () => {
  assert.deepEqual(shown("traderboard.io"), ["https://traderboard.io/share/opponent.jpg", "TraderBoard Beta: Stop losing to your emotions"]);
  assert.deepEqual(shown("traderboard.io", "patience"), ["https://traderboard.io/share/patience.jpg", "TraderBoard Beta"]);
  assert.equal(shown("localhost:8080", "calm")[0], "http://localhost:8080/share/calm.jpg");
  assert.equal(shown('bad"host')[0], "/share/opponent.jpg");
});

test("only a banner that exists can be asked for, and every line has one", () => {
  const dir = fileURLToPath(new URL("public", site));
  for (const no of ["nothing", "../logo", "Patience", "", undefined, ["calm", "calm"], '"><script>']) assert.equal(bannerOf(dir, no), undefined, String(no));
  const ids = [...fs.readFileSync(new URL("src/lib/lines.ts", site), "utf8").matchAll(/\{ id: "(\w+)"/g)].map(m => m[1]);
  assert.ok(ids.length > 0);
  for (const id of ids) assert.equal(bannerOf(dir, id), id);
});
