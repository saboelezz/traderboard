import assert from "node:assert/strict";
import { test } from "node:test";
import { COUNTRIES, countryOf, firstOf, LANGS, languagesOf } from "./languages.ts";

test("the clock tells the country, and the browser's language where it does not", () => {
  for (const [zone, country] of [["Asia/Riyadh", "SA"], ["America/Sao_Paulo", "BR"], ["Europe/Paris", "FR"], ["Asia/Seoul", "KR"], ["America/New_York", "US"], ["Asia/Calcutta", "IN"]]) assert.equal(countryOf(zone, []), country);
  assert.equal(countryOf("UTC", ["en", "pt-BR"]), "BR");
  assert.equal(countryOf("UTC", ["zh-Hant-TW"]), "TW");
  assert.equal(countryOf(undefined, ["en"]), null);
});

test("a first visit opens in the browser's own language, or else in the country's", () => {
  const first = (browser: string[], country: string | null) => firstOf(browser, () => country);
  assert.equal(first(["en-US", "en"], "SA"), "ar");
  assert.equal(first(["en-US"], "BR"), "pt");
  assert.equal(first(["fr-FR", "en"], "SA"), "fr");
  assert.equal(first(["de-DE", "de", "en-US"], "DE"), "en");
  assert.equal(first(["ru-RU"], "MX"), "es");
  assert.equal(first(["en-GB"], "GB"), "en");
  assert.equal(first([], null), "en");
});

test("every country offers English and only languages that are shown", () => {
  for (const c of COUNTRIES) {
    const l = languagesOf(c);
    assert.ok(l.includes("en") && l.every(x => LANGS.includes(x)), c);
    assert.equal(new Set(l).size, l.length, c);
  }
  assert.deepEqual(languagesOf("MA"), ["ar", "fr", "en"]);
  assert.deepEqual(languagesOf("CA"), ["en", "fr"]);
});
