import assert from "node:assert/strict";
import fs from "node:fs";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import express from "express";
import { serveSite, siteConfig } from "./site.ts";

// A small built site, asked as a browser and as an app that previews links would ask.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "site-"));
fs.copyFileSync(new URL("../../../trader-behavior/index.html", import.meta.url), path.join(dir, "index.html"));
fs.mkdirSync(path.join(dir, "files"));
fs.writeFileSync(path.join(dir, "files", "a.js"), "let a = 1;".repeat(200));
const app = express();
assert.ok(serveSite(app, dir));
app.use((_req, res) => { res.status(404).send("not a page"); });
const server = app.listen(0, "127.0.0.1");
await new Promise(ready => server.once("listening", ready));
after(() => { server.close(); server.closeAllConnections(); fs.rmSync(dir, { recursive: true }); });
const ask = (at: string, headers: Record<string, string> = {}) => fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}${at}`, { headers });
const title = (html: string) => /<title>([^<]*)/.exec(html)?.[1];

test("a page goes out compressed to browsers, and is the same page for everyone else", async () => {
  const browser = "gzip, deflate, br, zstd", packed = await ask("/", { "accept-encoding": browser }), plain = await ask("/", { "accept-encoding": "gzip, deflate" });
  assert.equal(packed.headers.get("content-encoding"), "br");
  assert.equal(plain.headers.get("content-encoding"), null);
  for (const r of [packed, plain]) assert.deepEqual([r.status, r.headers.get("content-type"), r.headers.get("vary"), r.headers.get("cache-control")], [200, "text/html; charset=utf-8", "Accept-Encoding", "no-cache"]);
  const text = await packed.text();
  assert.equal(text, await plain.text());
  assert.ok(text.includes("window.__TB_CONFIG__="));
  // Whoever has this very page already does not get it again. ("max-age=0" is what a browser says; without it Node would say "no-cache".)
  for (const [r, encoding] of [[packed, browser], [plain, "gzip, deflate"]] as const) assert.equal((await ask("/", { "accept-encoding": encoding, "if-none-match": r.headers.get("etag")!, "cache-control": "max-age=0" })).status, 304);
});

test("the texts of each address come with the build, and a new build brings new ones", async () => {
  const before = title(await (await ask("/")).text());
  assert.equal(title(await (await ask("/ar")).text()), before);
  fs.writeFileSync(path.join(dir, "heads.json"), JSON.stringify({ "/ar": { lang: "ar", dir: "rtl", page: "", title: "دفتر تداولاتك" } }));
  const page = await (await ask("/ar")).text();
  assert.equal(title(page), "دفتر تداولاتك");
  assert.ok(page.includes('<html lang="ar" dir="rtl">'));
  for (const at of ["/", "/trades", "/ar/trades", "/invite/ABCD1234"]) assert.equal(title(await (await ask(at)).text()), before, at);
  // Half a file, in the middle of a build: the last good one stands.
  fs.writeFileSync(path.join(dir, "heads.json"), '{"/ar": {"la');
  assert.equal(title(await (await ask("/ar")).text()), "دفتر تداولاتك");
});

test("the browser learns whether someone can write to us, and never where to", () => {
  const set = { CONTACT_EMAIL: "us@example.com", SMTP_USER: "box@example.com", SMTP_PASSWORD: "practice" };
  assert.equal(siteConfig(set).contact, true);
  assert.doesNotMatch(JSON.stringify(siteConfig(set)), /example|practice/);
  for (const env of [{}, { ...set, CONTACT_EMAIL: "" }, { ...set, SMTP_PASSWORD: undefined }, { CONTACT_EMAIL: "us@example.com", DOMAIN: "traderboard.io" }]) assert.equal(siteConfig(env).contact, false);
  assert.equal(siteConfig({ CONTACT_EMAIL: "us@example.com", DOMAIN: "localhost:8080" }).contact, true);
});

test("scripts and the API are not pages", async () => {
  assert.equal((await ask("/files/a.js")).headers.get("content-encoding"), "gzip");
  assert.equal((await ask("/files/gone.js")).status, 404);
  assert.equal(await (await ask("/api/anything")).text(), "not a page");
});
