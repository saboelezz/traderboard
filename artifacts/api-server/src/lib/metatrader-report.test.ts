import { test } from "node:test";
import assert from "node:assert/strict";
import { isMtReport, readMtReport } from "./metatrader-report.ts";

const MT4 = `<html><body><table>
<tr><td colspan=2><b>Account: 1234567</b></td><td colspan=3><b>Name: Test</b></td><td><b>Currency: USD</b></td></tr>
<tr><td colspan=13><b>Closed Transactions:</b></td></tr>
<tr><td>Ticket</td><td>Open Time</td><td>Type</td><td>Size</td><td>Item</td><td>Price</td><td>S / L</td><td>T / P</td><td>Close Time</td><td>Price</td><td>Commission</td><td>Taxes</td><td>Swap</td><td>Profit</td></tr>
<tr><td>1001</td><td>2026.11.02 10:15:00</td><td>buy</td><td>0.50</td><td>xauusd.m</td><td>2 650.10</td><td>0.00</td><td>0.00</td><td>2026.11.02 14:40:30</td><td>2 655.60</td><td>-3.50</td><td>0.00</td><td>0.00</td><td>275.00</td></tr>
<tr><td>1002</td><td>2026.11.03 09:00:00</td><td>sell</td><td>1.00</td><td>eurusd</td><td>1.08500</td><td>0.00</td><td>0.00</td><td>2026.11.04 11:00:00</td><td>1.08700</td><td>-7.00</td><td>0.00</td><td>-1.20</td><td>-200.00</td></tr>
<tr><td>1003</td><td>2026.11.01 08:00:00</td><td>balance</td><td colspan=10>Deposit</td><td>5 000.00</td></tr>
<tr><td>1004</td><td>2026.11.05 08:00:00</td><td>buy limit</td><td>0.10</td><td>eurusd</td><td>1.08000</td><td>0.00</td><td>0.00</td><td>2026.11.05 20:00:00</td><td>1.08100</td><td colspan=4>cancelled</td></tr>
<tr><td colspan=13><b>Open Trades:</b></td></tr>
<tr><td>Ticket</td><td>Open Time</td><td>Type</td><td>Size</td><td>Item</td><td>Price</td><td>S / L</td><td>T / P</td><td>Close Time</td><td>Price</td><td>Commission</td><td>Taxes</td><td>Swap</td><td>Profit</td></tr>
<tr><td>1005</td><td>2026.11.06 12:00:00</td><td>sell</td><td>0.20</td><td>gbpusd</td><td>1.27000</td><td>0.00</td><td>0.00</td><td>&nbsp;</td><td>1.26900</td><td>-1.40</td><td>0.00</td><td>0.00</td><td>20.00</td></tr>
<tr><td colspan=13><b>Working Orders:</b></td></tr>
</table></body></html>`;

const MT5 = `<html><body><div>Trade History Report</div><table>
<tr><th colspan=13>Account: 5551234 (USD, Demo, Hedge)</th></tr>
<tr><th colspan=13><div><b>Positions</b></div></th></tr>
<tr><td>Time</td><td>Position</td><td>Symbol</td><td>Type</td><td class="hidden" colspan="8"></td><td>Volume</td><td>Price</td><td>S / L</td><td>T / P</td><td>Time</td><td>Price</td><td>Commission</td><td>Swap</td><td colspan="2">Profit</td></tr>
<tr><td>2026.12.01 10:00:00</td><td>777</td><td>BTCUSD</td><td>buy</td><td class="hidden" colspan="8"></td><td>0.1</td><td>95000.00</td><td></td><td></td><td>2026.12.01 12:00:00</td><td>96000.00</td><td>-2.00</td><td>0.00</td><td colspan="2">100.00</td></tr>
<tr><th colspan=13><div><b>Orders</b></div></th></tr>
<tr><td>Open Time</td><td>Order</td><td>Symbol</td><td>Type</td><td>Volume</td><td>Price</td><td>S / L</td><td>T / P</td><td>Time</td><td>State</td></tr>
<tr><td>2026.12.01 10:00:00</td><td>778</td><td>BTCUSD</td><td>buy</td><td>0.1 / 0.1</td><td>market</td><td></td><td></td><td>2026.12.01 10:00:00</td><td>filled</td></tr>
<tr><th colspan=13><div><b>Deals</b></div></th></tr>
</table></body></html>`;

test("MT4 report: closed and open trades, deposits and cancelled orders left out", () => {
  assert.ok(isMtReport(MT4));
  const r = readMtReport(MT4, "UTC");
  assert.equal(r.version, 4);
  assert.equal(r.account, "1234567");
  assert.equal(r.currency, "USD");
  assert.equal(r.skipped, 2);
  assert.deepEqual(r.issues, []);
  assert.equal(r.trades.length, 3);
  const [gold, eur, open] = r.trades;
  assert.equal(gold.symbol, "XAUUSD");
  assert.equal(gold.asset, "XAU");
  assert.equal(gold.entryPrice, 2650.1);
  assert.equal(gold.fees, 3.5);
  assert.equal(gold.realizedPnl, 275);
  assert.equal(gold.timestamp.toISOString(), "2026-11-02T10:15:00.000Z");
  assert.equal(eur.direction, "sell");
  assert.equal(eur.realizedPnl, -201.2);
  assert.equal(open.isOpen, true);
  assert.equal(open.realizedPnl, null);
  assert.equal(open.exitPrice, null);
  // Same ticket, same key: a later report updates the trade instead of adding it twice.
  assert.equal(readMtReport(MT4, "UTC").trades[2].key, open.key);
});

test("MT5 report: positions only, server time read in the zone given", () => {
  assert.ok(isMtReport(MT5));
  const r = readMtReport(MT5, "Europe/Athens");
  assert.equal(r.version, 5);
  assert.equal(r.account, "5551234");
  assert.equal(r.trades.length, 1);
  const t = r.trades[0];
  assert.equal(t.symbol, "BTCUSD");
  assert.equal(t.positionSize, 0.1);
  assert.equal(t.exitPrice, 96000);
  assert.equal(t.fees, 2);
  assert.equal(t.realizedPnl, 100);
  assert.equal(t.timestamp.toISOString(), "2026-12-01T08:00:00.000Z");
  assert.equal(t.remarks, "MT5 ticket 777");
});

test("a lot becomes the amount it stands for, measured from the report's own results", () => {
  const line = (ticket: number, type: string, lots: string, symbol: string, entry: string, exit: string, profit: string) =>
    `<tr><td>${ticket}</td><td>2026.11.02 10:15:00</td><td>${type}</td><td>${lots}</td><td>${symbol}</td><td>${entry}</td><td>0.00</td><td>0.00</td><td>2026.11.02 14:40:30</td><td>${exit}</td><td>0.00</td><td>0.00</td><td>0.00</td><td>${profit}</td></tr>`;
  const head = MT4.slice(0, MT4.indexOf("<tr><td>1001"));
  const r = readMtReport(head + [
    line(1, "buy", "0.50", "EURUSDm", "1.08000", "1.08400", "200.00"),
    line(2, "sell", "0.20", "USDJPY", "150.000", "149.250", "100.50"),
    line(3, "buy", "1.00", "EURGBP", "0.85000", "0.85100", "127.00"),
    line(4, "buy", "0.10", "EURGBP", "0.85000", "0.85000", "0.00"),
    line(5, "sell", "2.00", "US30", "40000.0", "39950.0", "500.00"),
    line(6, "buy", "0.01", "XAUUSD", "2650.00", "2650.00", "0.00"),
  ].join("") + "</table></body></html>", "UTC");
  const amounts = r.trades.map(t => Math.round(t.positionSize * t.entryPrice));
  // 50,000 euros; 20,000 dollars; 100,000 euros at 1.27 dollars a pound, and a tenth of it; 5 dollars a point each; 1 ounce.
  assert.deepEqual(amounts, [54_000, 20_000, 107_950, 10_795, 400_000, 2_650]);
  assert.deepEqual(r.trades.map(t => t.lots), [0.5, 0.2, 1, 0.1, 2, 0.01]);
  assert.deepEqual([r.trades[0].symbol, r.trades[0].asset], ["EURUSD", "EUR"]);
});

test("a plain CSV is not taken for a MetaTrader report", () => {
  assert.equal(isMtReport("time,symbol,side\n2026-01-01,BTCUSDT,buy"), false);
});
