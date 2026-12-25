import { test } from "node:test";
import assert from "node:assert/strict";
import { payInfo, fetchCapital, capitalFlows } from "./binance-money.ts";
import { liveBalance, reprice } from "./live-balance.ts";

const NOW = Date.UTC(2026, 11, 24), DAY = 86_400_000;

test("Binance Pay: businesses, people, gifts and refunds; no email or phone number is kept", () => {
  const shop = { orderType: "PAY", amount: "-20", receiverInfo: { name: "Coffee Shop", type: "MERCHANT", email: "a@b.c", phoneNumber: "5" }, payerInfo: { name: "Me" } };
  assert.deepEqual(payInfo(shop), { type: "business", who: "Coffee Shop" });
  assert.deepEqual(payInfo({ orderType: "C2C", amount: "-5", receiverInfo: { binanceId: 123, type: "USER", email: "x@y.z" } }), { type: "person", who: "123" });
  assert.deepEqual(payInfo({ orderType: "C2C", amount: "5", payerInfo: { name: "Sam" }, receiverInfo: { name: "Me" } }), { type: "person", who: "Sam" });
  assert.equal(payInfo({ orderType: "CRYPTO_BOX", amount: "1" })?.type, "gift");
  assert.equal(payInfo({ orderType: "PAY_REFUND", amount: "1" })?.type, "refund");
  assert.equal(payInfo({ amount: "1" }), undefined);
});

test("P2P deals and withdrawals keep the price, the fee and where they went", async () => {
  const fake = async (url: any) => {
    const u = new URL(String(url)), p = u.pathname, json = (b: unknown) => new Response(JSON.stringify(b));
    if (p.endsWith("listUserOrderHistory")) return json({ code: "000000", success: true, data: u.searchParams.get("tradeType") === "SELL" ? [{ orderNumber: "1", tradeType: "SELL", asset: "USDT", fiat: "SAR", amount: "100", totalPrice: "376", unitPrice: "3.76", orderStatus: "COMPLETED", createTime: NOW - DAY, commission: "0", counterPartNickName: "ab***" }] : [] });
    if (p.endsWith("withdraw/history")) return json([{ id: "w", amount: "9", transactionFee: "1", coin: "USDT", status: 6, address: "TX123", network: "TRX", transferType: 0, applyTime: "2026-12-23 10:00:00" }]);
    return json(p.includes("/capital/") ? [] : { success: true, data: [] });
  };
  const { rows, refused } = await fetchCapital(NOW - 2 * DAY, NOW, { apiKey: "k", apiSecret: "s" }, fake as typeof fetch, NOW), flows = await capitalFlows(rows, fake as typeof fetch);
  assert.deepEqual(refused, []);
  assert.deepEqual(flows.find(f => f.via === "p2p")!.info, { who: "ab***", fiat: "SAR", fiatAmount: 376, rate: 3.76 });
  assert.deepEqual([flows.find(f => f.via === "crypto")!.info, flows.find(f => f.via === "crypto")!.amount], [{ network: "TRX", address: "TX123", fee: 1 }, -10]);
});

test("live balance: asks again only when due, follows prices in between, and survives an outage", async () => {
  let coins = "1", price = "100", asked = 0, down = false;
  const fake = (async (url: any) => {
    const u = String(url);
    if (u.includes("ticker/price")) return new Response(JSON.stringify([{ symbol: "BTCUSDT", price }]));
    if (down) return new Response(JSON.stringify({ code: -1, msg: "down" }), { status: 500 });
    if (u.includes("wallet/balance")) return new Response(JSON.stringify([{ walletName: "Spot", balance: "1" }, { walletName: "Funding", balance: "50", assetBalances: [{ asset: "USDT", free: "50" }] }]));
    asked++;
    return new Response(JSON.stringify({ balances: [{ asset: "BTC", free: coins, locked: "0" }] }));
  }) as typeof fetch;
  const l = { id: 991, exchange: "binance", market: "spot" }, k = { apiKey: "k", apiSecret: "s", passphrase: "" }, total = (r: Awaited<ReturnType<typeof liveBalance>>) => r.accounts.reduce((a, b) => a + b.total, 0);
  const [a, b] = await Promise.all([liveBalance(l, k, true, fake, NOW), liveBalance(l, k, true, fake, NOW)]);
  assert.deepEqual([total(a), total(b), asked, a.changed], [150, 150, 1, false]);
  price = "110";
  const c = await liveBalance(l, k, true, fake, NOW + 6_000);
  assert.deepEqual([total(c), asked], [160, 1]);
  coins = "2";
  const d = await liveBalance(l, k, true, fake, NOW + 31_000);
  assert.deepEqual([total(d), asked, d.changed], [270, 2, true]);
  down = true;
  const e = await liveBalance(l, k, true, fake, NOW + 62_000);
  assert.deepEqual([e.ok, total(e)], [false, 270]);
  assert.equal(reprice({ total: 100, coins: [{ coin: "X", amount: 1, usd: 100 }], unpriced: [], exchange: "binance", account: "spot", readAt: new Date(NOW) }, new Map(), NOW).total, 100);
});
