import assert from "node:assert/strict";
import { test } from "node:test";
import { LANGS } from "./languages.ts";
import { TOPICS } from "./topics.ts";

test("every topic and its question can be read in each language", async () => {
  for (const lang of LANGS.filter(l => l !== "en")) {
    const phrases: Record<string, string> = (await import(`./phrases/${lang}.ts`)).default;
    for (const text of TOPICS.flatMap(t => [t.name, t.ask])) assert.ok(phrases[text] && phrases[text] !== text, `${lang}: ${text}`);
  }
});
