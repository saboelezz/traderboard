import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import library from "../../../api-server/src/lib/research-library.json" with { type: "json" };
import { headsOf } from "../../scripts/heads.ts";
import { GROUPS, HABIT, habitAt, HABITS, headOf, HELPED, ONLY, otherNames } from "./habits.ts";
import { LANGS } from "./languages.ts";
import english from "./research-en.ts";

const src = fileURLToPath(new URL("..", import.meta.url)), others = LANGS.filter(l => l !== "en");
const PUT: Record<string, string> = { "&": "&#38;", "<": "&#60;", ">": "&#62;", '"': "&#34;" };
const inPage = (text: string) => text.replace(/[&<>"]/g, c => PUT[c]);

test("every habit has its texts, one address and one place in the list", () => {
  const ids = HABITS.map(h => h.id).sort(), places = HABITS.map(h => h.at);
  assert.deepEqual(ids, Object.keys(english.topics).sort());
  assert.deepEqual(GROUPS.flatMap(g => g.ids).sort(), ids);
  assert.equal(new Set(places).size, HABITS.length);
  for (const at of places) assert.match(at, /^[a-z]+(-[a-z]+)*$/);
  assert.equal(habitAt("Revenge-Trading"), HABIT.quick_after_loss);
  assert.equal(habitAt("held_losers"), HABIT.held_losers);
  assert.equal(habitAt("lottery"), HABIT.chasing);
  for (const none of ["", "nothing", null, undefined]) assert.equal(habitAt(none), undefined);
});

test("every study is one of the library's, told in the library's words, and opens", () => {
  const lines = new Set(library.items.map(i => i.found).filter(Boolean)), shelves = new Set(library.items.map(i => i.topic));
  // Withdrawn by its journal on 2 September 2026 (docs/RESEARCH_LIBRARY.md): neither in the library nor here.
  for (const title of [...library.items, ...HABITS.flatMap(h => h.studies)].map(s => s.title)) assert.doesNotMatch(title, /^procrastination, deadlines|^retracted/i);
  for (const h of HABITS) {
    assert.ok(shelves.has(h.shelf), h.shelf);
    assert.ok(h.studies.length > 0 && new Set(h.studies.map(s => s.url)).size === h.studies.length, h.id);
    for (const s of h.studies) {
      assert.match(s.url, /^https:\/\/(doi\.org\/10\.|arxiv\.org\/abs\/)/, s.cite);
      if (s.found) assert.ok(lines.has(s.found), `${h.id}, ${s.cite}: ${s.found}`);
    }
    // The same study is not told twice on one page.
    if (h.helped) assert.ok(h.studies.every(s => s.cite !== h.helped!.cite), h.id);
  }
});

test("each language says all of it in its own words", async () => {
  const load = async (file: string) => (await import(file).catch(() => null))?.default;
  for (const lang of others) {
    const phrases: Record<string, string> = await load(`./phrases/${lang}.ts`), found = (await load(`./found/${lang}.ts`)) ?? phrases;
    const say = (text: string) => phrases[text] ?? text, said = (text: string, own = phrases) => assert.ok(own[text] && own[text] !== text, `${lang}: ${text}`);
    for (const { name } of GROUPS) said(name);
    for (const { helped } of HELPED) said(helped.line);
    for (const text of [ONLY, "Trading habits", "Also called: {names}", "One thing for next time"]) said(text);
    for (const h of HABITS) {
      said(h.tip);
      // Some languages take the English word.
      if (h.also) assert.ok(phrases[h.also], `${lang}: ${h.also}`);
      if (h.helped) assert.ok(found[h.helped.line] || phrases[h.helped.line], `${lang}: ${h.helped.line}`);
      for (const s of h.studies) if (s.found) said(s.found, found);
      assert.equal(new Set(otherNames(h, say)).size, otherNames(h, say).length, `${lang} ${h.id}`);
    }
  }
});

test("a habit's other name opens its title, as people search for it", () => {
  const same = (text: string) => text, words = { "revenge trading": "intikam işlemi" } as Record<string, string>;
  assert.equal(headOf(HABIT.quick_after_loss, english.topics.quick_after_loss, "en", same).title, "Revenge trading: Trading again right after a loss");
  assert.equal(headOf(HABIT.quick_after_loss, { ...english.topics.quick_after_loss, name: "N" }, "tr", t => words[t] ?? t).title, "İntikam işlemi: N");
  assert.equal(headOf(HABIT.stop_loss, english.topics.stop_loss, "en", same).title, "Stop-losses");
  assert.deepEqual(otherNames(HABIT.quick_after_loss, t => words[t] ?? t), ["intikam işlemi", "revenge trading"]);
  assert.deepEqual(otherNames(HABIT.chasing, () => "FOMO، الخوف"), ["FOMO، الخوف"]);
});

test("before the scripts run, each page already says what it is about", async () => {
  const heads = await headsOf(src), drawn = readFileSync(new URL("../pages/Habits.tsx", import.meta.url), "utf8");
  for (const lang of LANGS) {
    const first = lang === "en" ? "" : `/${lang}`;
    for (const h of HABITS) {
      const { title, about, text = "" } = heads[`${first}/habits/${h.at}`];
      assert.ok(title?.endsWith(" · TraderBoard Beta") && about && about.length < 400, `${lang} ${h.at}`);
      for (const s of h.studies) assert.ok(text.includes(`<a href="${s.url}">${inPage(s.title)}</a>`), `${lang} ${h.at}: ${s.title}`);
      // Every habit of the group, in this language, and the way to all of them.
      const ways = [...text.matchAll(/<a href="(\/[^"]+)">/g)].map(m => m[1]), group = GROUPS.find(g => g.ids.includes(h.id))!;
      assert.deepEqual(ways, [`${first}/habits`, ...group.ids.filter(id => id !== h.id).map(id => `${first}/habits/${HABIT[id].at}`)]);
      assert.ok(ways.every(way => heads[way]), `${lang} ${h.at}`);
      assert.doesNotMatch(text, /undefined|\{\w+\}|\[object/);
      if (lang !== "en") assert.ok(text !== heads[`/habits/${h.at}`].text && !text.includes(inPage(english.topics[h.id].found)), `${lang} ${h.at}`);
    }
    assert.equal(heads[`${first}/habits`].text!.match(/<a href="/g)!.length, HABITS.length);
  }
  const text = heads["/habits/holding-losing-trades"].text!, { name, what, found, how } = english.topics.held_losers;
  const order = [name, "Also called: disposition effect", what, "One thing for next time", HABIT.held_losers.tip, HABIT.held_losers.helped!.line, "What studies found", found, HABIT.held_losers.studies[0].found!, "In your trades", how, ONLY, "After a loss"].map(part => text.indexOf(inPage(part)));
  assert.ok(order.every((at, i) => at >= 0 && at > (order[i - 1] ?? -1)), order.join());
  // The page that the scripts draw has its parts in the same order.
  const parts = ["<h1", "Also called: {names}", "text.what", "One thing for next time", "habit.tip", "habit.helped.line", "tx.foundTitle", "text.found", "habit.studies.map", "tx.howTitle", "text.how", "say(group.name)"].map(part => drawn.indexOf(part, drawn.indexOf("function One(")));
  assert.ok(parts.every((at, i) => at >= 0 && at > (parts[i - 1] ?? -1)), parts.join());
});
