import { test } from "node:test";
import assert from "node:assert/strict";
import { bitgetAccess, bitgetFills, okxAccess } from "./exchange-okx-bitget.ts";

const reply = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

test("only read-only OKX and Bitget keys pass", () => {
  assert.equal(okxAccess("read_only").readOnly, true);
  assert.equal(okxAccess("read_only,trade").readOnly, false);
  assert.equal(okxAccess("").readOnly, false);
  assert.equal(bitgetAccess(["readonly", "spotr"]).readOnly, true);
  assert.equal(bitgetAccess(["spotr", "spotw"]).readOnly, false);
  assert.equal(bitgetAccess(["withdraw"]).readOnly, false);
});

test("Bitget futures fills read sizes, fees and closes", async () => {
  const now = Date.UTC(2026, 11, 20);
  const fake = async () => reply({ code: "00000", data: { fillList: [
    { tradeId: "9", symbol: "ETHUSDT", cTime: String(now - 1000), side: "sell", tradeSide: "close", baseVolume: "0.5", price: "3500", profit: "12", feeDetail: [{ feeCoin: "USDT", totalFee: "-0.9" }] },
  ] } });
  const { rows } = await bitgetFills({ exchange: "bitget", market: "futures", apiKey: "k", apiSecret: "s", passphrase: "p", since: new Date(now - 86_400_000), until: new Date(now), symbols: [] }, fake as typeof fetch, now);
  assert.equal(rows.length, 1);
  assert.deepEqual([rows[0].quantity, rows[0].fee, rows[0].closes, rows[0].positionSide, rows[0].pnl], [0.5, 0.9, true, "long", 12]);
});

