import assert from "node:assert/strict";
import { test } from "node:test";
import { loadLang, say, setSayLang, TOUCH } from "./say.ts";

test("a touch screen reads no mouse and no Ctrl key, in every language", async () => {
  const mouse = "Click to filter. Hold Ctrl to add.";
  assert.equal(say(mouse), mouse);
  globalThis.matchMedia = (() => ({ matches: true })) as unknown as typeof matchMedia;
  try {
    for (const lang of ["en", "ar", "tr", "es", "zh", "ru", "ko", "fr", "pt"]) {
      await loadLang(lang);
      setSayLang(lang);
      for (const [text, touch] of Object.entries(TOUCH)) {
        assert.doesNotMatch(say(text), /Ctrl|mouse|click|clique|souris/i);
        assert.equal(say(text) === touch, lang === "en", `${lang}: ${touch}`);
      }
    }
  } finally { setSayLang("en"); delete (globalThis as { matchMedia?: unknown }).matchMedia; }
});
