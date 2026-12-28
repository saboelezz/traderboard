import assert from "node:assert/strict";
import { test } from "node:test";
import { flagOf, pairOf, pairTitle, sizeText } from "./forex.ts";
import { say, setPairWords, setSayLang, withoutBalance, worded } from "./say.ts";

test("currency pairs and metals are pairs; coins, indices and stable coins are not", () => {
  assert.deepEqual(pairOf("EURUSD"), ["EUR", "USD"]);
  assert.deepEqual(pairOf("XAUUSD"), ["XAU", "USD"]);
  for (const other of ["EURUSDT", "BTCUSD", "BTCUSDT", "US30", "SOL", "EUR"]) assert.equal(pairOf(other), null, other);
  assert.deepEqual(["GBPJPY", "XAUUSD", "XAGEUR", "BTC"].map(pairTitle), ["GBP/JPY", "Gold", "Silver/EUR", null]);
  assert.deepEqual([flagOf("AUD"), flagOf("CHF"), flagOf("ZAR")], ["au", "ch", null]);
});

test("a MetaTrader size is told in lots, any other in coins", () => {
  assert.deepEqual([sizeText(50_000, 0.5), sizeText(100_000, 1), sizeText(0.25, null, "BTC"), sizeText(1234.5)], ["0.5 lots", "1 lot", "0.25 BTC", "1,234.5"]);
});

test("someone with MetaTrader trades only reads about pairs, and blanks keep their names", () => {
  assert.deepEqual([worded("Search a coin"), worded("Futures"), withoutBalance()], ["Search a coin", "Futures", null]);
  setPairWords(true);
  try {
    assert.equal(say("{coin} is number {n} of your {m} main coins by result.", { coin: "EURUSD", n: 2, m: 4 }), "EURUSD is number 2 of your 4 main pairs by result.");
    assert.deepEqual([worded("Futures"), worded("Dollar coins")], ["CFD", "Dollar coins"]);
    assert.match(withoutBalance()!, /MetaTrader/);
    setSayLang("tr");
    assert.deepEqual(["Bir çubuğa, coine veya {coin} yazısına tıkla.", "Bu coinin coinler içindeki yeri", "Coin fiyatları", "Bir coini Bitcoin ve Dolar coinleri ile", "Vadeli"].map(worded),
      ["Bir çubuğa, pariteye veya {coin} yazısına tıkla.", "Bu paritenin pariteler içindeki yeri", "Parite fiyatları", "Bir pariteyi Bitcoin ve Dolar coinleri ile", "CFD"]);
    setSayLang("ar");
    assert.deepEqual(["عقود آجلة", "عقود آجلة بالدولار", "Futuros en USD", "USD-фьючерсы", "U 本位合约", "USD 선물", "كل العملات"].map(worded), [...Array(6).fill("CFD"), "كل العملات"]);
  } finally { setPairWords(false); setSayLang("en"); }
});
