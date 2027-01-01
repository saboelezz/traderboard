import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { headsOf, PICTURE, sitemap, SLOGAN, TOLD } from "../../scripts/heads.ts";
import { OPEN_PAGES, pathIn } from "./address.ts";
import { HABITS } from "./habits.ts";
import { langOf, LANGS } from "./languages.ts";

const src = fileURLToPath(new URL("..", import.meta.url)), others = LANGS.filter(l => l !== "en");
/** Each habit has a page of its own under /habits. */
const COUNT = LANGS.length * (OPEN_PAGES.length + HABITS.length);

test("an address names a language only where its first part is one that can be chosen", () => {
  for (const [path, lang] of [["/ar", "ar"], ["/ar/", "ar"], ["/tr/library", "tr"], ["/AR/library", "ar"], ["/en/about", "en"]]) assert.equal(langOf(path), lang, path);
  for (const path of ["/", "", "/library", "/arabic", "/trade/12", "/coin/ar", "/ru", "/share/ar"]) assert.equal(langOf(path), null, path);
});

test("a link keeps the language, and English has the address without one", () => {
  for (const [to, there] of [["/", "/ar"], ["/#plans", "/ar#plans"], ["/library", "/ar/library"], ["/what-you-get#review", "/ar/what-you-get#review"]]) {
    assert.equal(pathIn("ar", to), there);
    for (const lang of ["en", null] as const) assert.equal(pathIn(lang, to), to);
  }
});

test("the list of open pages is the one that App.tsx draws", () => {
  const drawn = /function OpenPages[\s\S]*?<\/Switch>/.exec(readFileSync(new URL("../App.tsx", import.meta.url), "utf8"))![0];
  assert.deepEqual([...drawn.matchAll(/<Route path="\/([^"]*)"/g)].map(m => m[1].replace("/:which?", "")).sort(), [...OPEN_PAGES].sort());
  assert.deepEqual(Object.keys(TOLD).sort(), [...OPEN_PAGES].sort());
});

test("whoever searches in a language reads about each page in it", async () => {
  for (const lang of others) {
    const phrases: Record<string, string> = (await import(`./phrases/${lang}.ts`)).default;
    for (const text of [SLOGAN, PICTURE, ...Object.values(TOLD).flat()]) assert.ok(phrases[text] && phrases[text] !== text, `${lang}: ${text}`);
  }
  const heads = await headsOf(src);
  assert.equal(Object.keys(heads).length, COUNT);
  for (const [at, { lang, dir, page, title, about, picture }] of Object.entries(heads)) {
    assert.equal(at, pathIn(lang, `/${page}`));
    assert.equal(dir, lang === "ar" ? "rtl" : "ltr");
    assert.equal(picture, lang === "en" ? undefined : `/share/opponent-${lang}.jpg`, `${lang} has no picture for link previews: python scripts/banners.py --previews draws it`);
    if (at === "/") { assert.equal(title, undefined); continue; } // index.html says it
    assert.ok(title?.includes("TraderBoard Beta") && about && about.length < (page.startsWith("habits/") ? 400 : 300), at);
    if (lang !== "en") assert.ok(title !== heads[`/${page}`].title && about !== heads[`/${page}`].about, at);
  }
  assert.equal(heads["/ar"].share, "TraderBoard Beta: لا تخلّي مشاعرك تخسّرك");
  assert.equal(heads["/es/library"].title, "Biblioteca de investigación · TraderBoard Beta"); // as the menu and the page itself call it
});

test("the list for search engines has every address once", async () => {
  const listed = [...sitemap(Object.keys(await headsOf(src))).matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  assert.equal(new Set(listed).size, COUNT);
  for (const at of ["/", "/library", "/habits/overtrading", "/ar", "/ar/habits", "/zh/habits/revenge-trading", "/tr/what-you-get", "/ko/terms"]) assert.ok(listed.includes(`https://traderboard.io${at}`), at);
});
