import { test } from "node:test";
import assert from "node:assert/strict";
import { ledgerTotals } from "./binance-money.ts";

test("the exchange's ledger is added up per day and contract, also under its file names", async () => {
  const at = Date.UTC(2025, 1, 1, 10), row = (type: string, amount: number, coin = "USDT") => ({ type, time: at, coin, amount, symbol: "BTCUSDT" });
  const t = await ledgerTotals([row("REALIZED_PNL", 5), row("Realized Profit and Loss", 1), row("COMMISSION", -2), row("FUNDING_FEE", -9), row("TRANSFER", 100)], (async () => { throw new Error("no prices needed"); }) as unknown as typeof fetch);
  assert.deepEqual(t, [{ day: "2025-02-01", symbol: "BTCUSDT", coin: "USDT", pnl: 6, fee: 2, pnlUsd: 6, feeUsd: 2 }]);
});
