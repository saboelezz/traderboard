import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { withHead, type Heads } from "./page-head.ts";
import { withShareAddress } from "./share-link.ts";

const html = fs.readFileSync(new URL("../../../trader-behavior/index.html", import.meta.url), "utf8");
const heads: Heads = {
  "/": { lang: "en", dir: "ltr", page: "" },
  "/library": { lang: "en", dir: "ltr", page: "library", title: "Library", about: "Studies and books" },
  "/habits/sunk-cost": { lang: "en", dir: "ltr", page: "habits/sunk-cost", title: "Sunk cost", about: "Holding on", text: "<h1>Holding on</h1><p>It costs $& and $1</p>" },
  "/ar": { lang: "ar", dir: "rtl", page: "", title: "دفتر تداولاتك", about: "صفقاتك في صورة واحدة", share: "TraderBoard Beta: لا تخلّي مشاعرك تخسّرك", picture: "/share/opponent-ar.jpg", says: "خصمك الحقيقي مو السوق" },
  "/ar/library": { lang: "ar", dir: "rtl", page: "library", title: 'مكتبة "الأبحاث"', about: 'Books & <b>"studies"</b> for $1' },
};
const asked = (url: string, host: string | undefined = "traderboard.io", banner?: string) => withShareAddress(withHead(html, url, heads, host && `https://${host}`), host, banner);
/** What a reader without scripts finds in the page. */
const read = (page: string) => {
  const meta = (name: string) => new RegExp(`="${name}" content="([^"]*)"`).exec(page)?.[1];
  return { html: /<html ([^>]*)>/.exec(page)?.[1], title: /<title>([^<]*)<\/title>/.exec(page)?.[1], about: meta("description"), share: meta("og:title"), shareAbout: meta("og:description"), picture: meta("og:image"), says: meta("og:image:alt") };
};
const links = (page: string) => [...page.matchAll(/<link rel="(?:alternate" hreflang="([\w-]+)|(canonical))" href="([^"]+)"/g)].map(m => [m[1] ?? m[2], m[3]]);

test("an open page is written in the language of its address", () => {
  assert.deepEqual(read(asked("/ar")), {
    html: 'lang="ar" dir="rtl"', title: "دفتر تداولاتك", about: "صفقاتك في صورة واحدة", share: "TraderBoard Beta: لا تخلّي مشاعرك تخسّرك", shareAbout: "صفقاتك في صورة واحدة", picture: "https://traderboard.io/share/opponent-ar.jpg", says: "خصمك الحقيقي مو السوق",
  });
  const library = read(asked("/library"));
  assert.deepEqual([library.html, library.title, library.share, library.about, library.picture], ['lang="en" dir="ltr"', "Library", "Library", "Studies and books", "https://traderboard.io/share/opponent.jpg"]);
});

test("what a habit's page says stands under the waiting sign, and nowhere else", () => {
  const put = '<main class="told"><h1>Holding on</h1><p>It costs $& and $1</p></main>';
  for (const url of ["/habits/sunk-cost", "/habits/sunk-cost/", "/habits/Sunk-Cost?fbclid=x"]) {
    const page = asked(url);
    assert.ok(page.includes(`<p class="wait-line"></p></div>${put}</div>`), url);
    assert.equal(page.split('class="told"').length, 2, url);
  }
  assert.deepEqual(links(asked("/habits/sunk-cost")).at(-1), ["canonical", "https://traderboard.io/habits/sunk-cost"]);
  for (const url of ["/", "/library", "/ar", "/habits", "/habits/nothing", "/trades"]) assert.ok(asked(url).includes('<main class="told"></main>'), url);
});

test("no text can leave its place in the page", () => {
  const page = asked("/ar/library"), { title, about } = read(page);
  assert.equal(title, "مكتبة &#34;الأبحاث&#34;");
  assert.equal(about, "Books &#38; &#60;b&#62;&#34;studies&#34;&#60;/b&#62; for $1");
  assert.equal(page.match(/<title>/g)?.length, 1);
});

test("each page names itself in every language, with English for everyone else", () => {
  const all = [["en", "https://traderboard.io/library"], ["ar", "https://traderboard.io/ar/library"], ["x-default", "https://traderboard.io/library"]];
  for (const url of ["/library", "/library/", "/en/library", "/library?fbclid=x&headline=y"]) assert.deepEqual(links(asked(url)), [...all, ["canonical", "https://traderboard.io/library"]], url);
  for (const url of ["/ar/library", "/AR/library/"]) assert.deepEqual(links(asked(url)), [...all, ["canonical", "https://traderboard.io/ar/library"]], url);
  assert.deepEqual(links(asked("/en")), [["en", "https://traderboard.io/"], ["ar", "https://traderboard.io/ar"], ["x-default", "https://traderboard.io/"], ["canonical", "https://traderboard.io/"]]);
  assert.deepEqual(links(asked("/ar", "")), []);
});

test("the start page keeps its own words, and every other address the whole page", () => {
  const before = withShareAddress(html, "traderboard.io");
  assert.deepEqual(read(asked("/")), read(before));
  for (const url of ["/trades", "/sign-in", "/sign-up/verify", "/invite/ABCD1234", "/ar/trades", "/ar/ar", "/constructor", "/ar/__proto__", "/arabic", "//", "/?"]) assert.deepEqual(read(asked(url)), read(before), url);
  for (const url of ["/trades", "/ar/trades", "/constructor"]) assert.equal(asked(url), before, url);
  assert.equal(withHead(html, "/ar", {}, "https://traderboard.io"), html);
});

test("a shared line shows its banner in every language", () => {
  for (const url of ["/?line=patience", "/ar?line=patience", "/?fbclid=x&line=patience"]) {
    const page = asked(url, "traderboard.io", "patience"), { share, picture, says } = read(page);
    assert.deepEqual([share, picture, says], ["TraderBoard Beta", "https://traderboard.io/share/patience.jpg", read(html).says], url);
    // A preview would follow it to the page without the line.
    assert.ok(!page.includes('rel="canonical"'), url);
  }
});
