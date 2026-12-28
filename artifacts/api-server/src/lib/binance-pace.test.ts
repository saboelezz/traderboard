import { test } from "node:test";
import assert from "node:assert/strict";
import { ExchangeError, getJson } from "./exchange-fills.ts";
import { restLeft } from "./binance-pace.ts";

const real = globalThis.fetch;
test("All customers wait together when Binance says the minute is nearly used, and nobody asks while it blocks us", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.parse("2026-12-16T10:00:20Z") });
  t.after(() => { globalThis.fetch = real; });
  let asked = 0, headers: Record<string, string> = {}, status = 200;
  globalThis.fetch = (async () => { asked++; return new Response("[]", { status, headers }); }) as typeof fetch;
  const ask = (url = "https://api.binance.com/api/v3/myTrades") => getJson(fetch, url, {}).then(() => "ok", (e: ExchangeError) => e.code);
  const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

  headers = { "x-mbx-used-weight-1m": "4000" };
  assert.deepEqual([await ask(), await ask(), asked], ["ok", "ok", 2]);
  headers = { "x-mbx-used-weight-1m": "4900" };
  await ask();
  headers = {};
  const waiting = [ask(), ask()];
  await settle();
  assert.equal(asked, 3); // both wait for the next minute
  assert.equal(await ask("https://fapi.binance.com/fapi/v1/income"), "ok"); // futures has a limit of its own
  assert.equal(await ask("https://api.bybit.com/v5/market"), "ok");
  t.mock.timers.tick(41_000);
  assert.deepEqual(await Promise.all(waiting), ["ok", "ok"]);

  status = 418; headers = { "retry-after": "7200" };
  assert.equal(await ask(), "rate_limited");
  const before = asked;
  status = 200; headers = {};
  assert.deepEqual([await ask(), await ask(), asked - before], ["rate_limited", "rate_limited", 0]);
  assert.equal(restLeft("https://api.binance.com/api/v3/account"), 7_200_000);
  t.mock.timers.tick(7_200_000);
  assert.equal(await ask(), "ok");
});
