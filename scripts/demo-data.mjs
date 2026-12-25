#!/usr/bin/env node
// Makes believable demo data for one account: about six months of a crypto trader on
// Binance (spot) and Bybit (futures), with day notes. It prints SQL; nothing else is needed.
//
//   node scripts/demo-data.mjs <user_id> [--end 2026-12-20] [--months 6] [--replace-all] > demo.sql
//   psql "$DATABASE_URL" -f demo.sql
//
// The trader lives in Riyadh (UTC+3). Prices are an invented random walk, not market history.
// The same habits the site looks for are built in, at believable rates:
//   quick re-entry after a loss, bigger trades after a loss, losers held too long,
//   late-night trading, and busy days after a bad day. They show up less in the last two
//   months, so the story is "getting better, still costing money".
// Running it again gives the same data and replaces the earlier demo rows (source_key 'demo:…').
// --replace-all also deletes every other trade, fill and day note of that account first.

const args = process.argv.slice(2);
const userId = args.find(a => !a.startsWith("--"));
const opt = (name, dflt) => { const i = args.indexOf("--" + name); return i >= 0 ? args[i + 1] : dflt; };
if (!userId) { console.error("usage: node scripts/demo-data.mjs <user_id> [--end YYYY-MM-DD] [--months 6] [--replace-all]"); process.exit(1); }
const replaceAll = args.includes("--replace-all");
const months = Number(opt("months", "6"));
const endDay = opt("end", new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10)); // today in Riyadh
const TZ = 3; // hours ahead of UTC

// ── Seeded random, so the demo is the same every time ──
let seed = 20261220;
const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const uni = (a, b) => a + (b - a) * rnd();
const int = (a, b) => Math.floor(uni(a, b + 1));
const pick = arr => arr[Math.floor(rnd() * arr.length)];
const chance = p => rnd() < p;
const weighted = list => { let r = rnd() * list.reduce((s, x) => s + x[1], 0); for (const x of list) { if ((r -= x[1]) <= 0) return x[0]; } return list[0][0]; };

// ── Coins: starting price, daily swing, how often traded ──
const COINS = {
  BTC:  { price: 88000,    vol: 0.025, w: 30, dp: 1 },
  ETH:  { price: 3100,     vol: 0.032, w: 22, dp: 2 },
  SOL:  { price: 165,      vol: 0.042, w: 18, dp: 3 },
  XRP:  { price: 2.2,      vol: 0.045, w: 9,  dp: 4 },
  BNB:  { price: 690,      vol: 0.025, w: 7,  dp: 2 },
  DOGE: { price: 0.21,     vol: 0.055, w: 8,  dp: 5 },
  PEPE: { price: 0.0000115, vol: 0.075, w: 6, dp: 10 },
};
const round = (x, dp) => Number(x.toFixed(dp));
const sig = x => Number(x.toPrecision(6));

// ── Calendar ──
const end = new Date(endDay + "T00:00:00Z");
const start = new Date(end); start.setUTCMonth(start.getUTCMonth() - months);
const days = [];
for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) days.push(d.toISOString().slice(0, 10));
const lastDay = days[days.length - 1];

// daily prices
const price = {};
for (const [c, info] of Object.entries(COINS)) {
  let p = info.price; price[c] = {};
  for (const day of days) { p *= Math.exp((rnd() - 0.5) * 2 * info.vol); price[c][day] = p; }
}

// local (Riyadh) day + minutes → UTC Date
const at = (day, minutes) => new Date(Date.parse(day + "T00:00:00Z") + (minutes - TZ * 60) * 60e3);

const trades = [];
const notes = [];
let prevDayNet = 0;
let lastLost = false;   // was the trader's last finished trade a loss?
let calmer = false;     // last two months: the habits ease off

function makeTrade(day, minute, { sizeMul = 1, winP = 0.57, quick = false, deepLoser = false, coin = null, market = null, wideStop = false }) {
  // after a loss the next trade is often bigger (risk-seeking after losses)
  if (sizeMul === 1 && lastLost && chance(calmer ? 0.35 : 0.6)) sizeMul = uni(1.25, 1.9);
  coin ??= weighted(Object.entries(COINS).map(([c, i]) => [c, i.w]));
  market ??= chance(0.6) ? "spot" : "futures";
  const futures = market === "futures";
  const long = futures ? chance(0.62) : true;
  const lev = futures ? pick([3, 5, 5, 10]) : 1;
  const margin = (futures ? uni(250, 700) : uni(600, 2200)) * sizeMul;
  const notional = margin * lev;
  const info = COINS[coin];
  const entry = price[coin][day] * uni(0.985, 1.015);
  const qty = notional / entry;
  const win = chance(winP);
  // price move in the trade's favour (+) or against it (−)
  const scale = futures ? 0.55 : 1;
  let move = win ? uni(0.5, 2.3) * scale : -uni(0.45, wideStop ? 2.4 : 1.7) * scale;
  if (deepLoser) move = -uni(2.2, 4.5) * scale;
  const exit = entry * (1 + (long ? 1 : -1) * move / 100);
  // losers are held longer than winners (the disposition effect); quick re-entries are short either way
  const holdMin = deepLoser ? uni(10 * 60, 40 * 60)
    : quick ? (win ? uni(5, 30) : uni(10, 75))
    : win ? uni(15, 160) : calmer ? uni(25, 240) : uni(35, 400);
  const opened = at(day, minute);
  const closed = new Date(opened.getTime() + holdMin * 60e3);
  const feeRate = futures ? 0.00055 : 0.001;
  const fees = notional * feeRate + qty * exit * feeRate;
  const gross = qty * (exit - entry) * (long ? 1 : -1);
  const t = {
    timestamp: opened, closedAt: closed, exchange: futures ? "bybit" : "binance", instrumentType: market,
    asset: coin, symbol: coin + "USDT", direction: long ? "buy" : "sell",
    positionSize: round(qty, qty >= 100 ? 0 : qty >= 1 ? 3 : 5), entryPrice: round(entry, info.dp), exitPrice: round(exit, info.dp),
    fees: round(fees, 2), realizedPnl: round(gross, 2), leverage: lev, marginUsed: round(margin, 2), isOpen: false,
  };
  trades.push(t);
  lastLost = gross - fees < 0;
  return t;
}

for (const [i, day] of days.entries()) {
  const late = i > days.length - 62;              // last two months: fewer habits
  calmer = late;
  const weekend = [5, 6].includes(new Date(day + "T00:00:00Z").getUTCDay()); // Fri, Sat in Riyadh
  if (!chance(weekend ? 0.55 : 0.8)) { prevDayNet = 0; continue; }

  const busy = prevDayNet < -120 && chance(late ? 0.3 : 0.55);
  let n = busy ? int(9, 14) : int(2, 5);
  let minute = int(10 * 60, 17 * 60);            // first trade between 10:00 and 17:00
  const dayTrades = [];
  let quickCount = 0, lateNight = false, heldLong = false;

  // a late night session, mostly after a bad day
  if (chance(prevDayNet < -80 ? (late ? 0.2 : 0.4) : 0.1)) {
    lateNight = true;
    let m = int(30, 3 * 60);
    for (let k = int(1, 3); k > 0; k--) { dayTrades.push(makeTrade(day, m, { winP: 0.36, wideStop: true })); m += int(20, 70); }
  }

  while (n-- > 0 && minute < 23 * 60 + 30) {
    const deep = chance(late ? 0.06 : 0.11);
    const t = makeTrade(day, minute, { deepLoser: deep, winP: busy ? 0.42 : 0.57, wideStop: busy });
    if (deep) heldLong = true;
    dayTrades.push(t);
    let last = t;
    // after a loss: jump back in quickly, often bigger
    while (last.realizedPnl - last.fees < 0 && chance(late ? 0.25 : 0.42)) {
      quickCount++;
      const back = Math.round((last.closedAt.getTime() - Date.parse(day + "T00:00:00Z")) / 60e3) + TZ * 60 + int(3, 25);
      if (back > 24 * 60 - 30) break;
      last = makeTrade(day, back, { sizeMul: chance(0.6) ? uni(1.6, 2.6) : 1, winP: 0.33, wideStop: true, coin: last.asset, market: last.instrumentType, quick: true });
      dayTrades.push(last);
    }
    minute = Math.max(minute, Math.round((last.closedAt.getTime() - Date.parse(day + "T00:00:00Z")) / 60e3) + TZ * 60) + int(20, busy ? 50 : 150);
  }

  const net = dayTrades.reduce((s, t) => s + t.realizedPnl - t.fees, 0);
  prevDayNet = net;

  if (chance(0.45) || (day > days[days.length - 15])) {
    const bad = quickCount > 0 || lateNight || busy;
    const mood = bad ? pick(["anxious", "distracted", "anxious", "neutral"]) : net > 0 ? pick(["focused", "confident", "focused"]) : pick(["neutral", "focused", "distracted"]);
    const sleep = lateNight ? "poor" : bad ? pick(["average", "poor"]) : pick(["good", "good", "average"]);
    const text = quickCount > 1 ? pick(["Lost the first trade and kept chasing it.", "Wanted the loss back before lunch.", "Too many entries after the stop hit."])
      : busy ? pick(["Traded far too much today.", "Could not sit still after yesterday."])
      : heldLong ? pick(["Moved my stop instead of taking the loss.", "Held the loser hoping it would come back."])
      : net > 0 ? pick(["Waited for my setups.", "Stuck to the plan.", "Small size, clean entries.", null])
      : pick(["Normal day, setups did not work.", null]);
    notes.push({ date: day, mood, sleep, planFollowed: !bad && !heldLong, notes: text,
      market: pick(["BTC ranging", "Strong move on ETH", "Choppy market", "Alts bleeding", "Quiet weekend", null]) });
  }
}

// three positions still open on the last two days
for (const [coin, market] of [["BTC", "futures"], ["SOL", "spot"], ["ETH", "futures"]]) {
  const t = makeTrade(chance(0.5) ? lastDay : days[days.length - 2], int(9 * 60, 13 * 60), { coin, market });
  Object.assign(t, { closedAt: null, exitPrice: null, realizedPnl: null, isOpen: true });
}

// ── SQL ──
const q = v => v == null ? "NULL" : typeof v === "number" ? String(v) : typeof v === "boolean" ? String(v) : v instanceof Date ? `'${v.toISOString()}'` : `'${String(v).replace(/'/g, "''")}'`;
const out = ["BEGIN;"];
if (replaceAll) {
  out.push(`DELETE FROM trade_tags WHERE trade_id IN (SELECT id FROM trades WHERE user_id = ${q(userId)});`);
  out.push(`DELETE FROM trades WHERE user_id = ${q(userId)};`, `DELETE FROM trade_fills WHERE user_id = ${q(userId)};`, `DELETE FROM day_notes WHERE user_id = ${q(userId)};`);
} else {
  out.push(`DELETE FROM trade_tags WHERE trade_id IN (SELECT id FROM trades WHERE user_id = ${q(userId)} AND source_key LIKE 'demo:%');`);
  out.push(`DELETE FROM trades WHERE user_id = ${q(userId)} AND source_key LIKE 'demo:%';`);
}
trades.sort((a, b) => a.timestamp - b.timestamp);
trades.forEach((t, i) => out.push(
  `INSERT INTO trades (user_id, timestamp, exchange, instrument_type, closed_at, asset, symbol, direction, position_size, entry_price, exit_price, fees, realized_pnl, leverage, margin_used, is_open, source_key) VALUES (` +
  [userId, t.timestamp, t.exchange, t.instrumentType, t.closedAt, t.asset, t.symbol, t.direction, t.positionSize, t.entryPrice, t.exitPrice, t.fees, t.realizedPnl, t.leverage, t.marginUsed, t.isOpen, `demo:${i + 1}`].map(q).join(", ") + ");"));
for (const n of notes) out.push(
  `INSERT INTO day_notes (user_id, date, notes, emotional_state, plan_followed, sleep_quality, market_context) VALUES (` +
  [userId, n.date, n.notes, n.mood, n.planFollowed, n.sleep, n.market].map(q).join(", ") +
  `) ON CONFLICT (user_id, date) DO UPDATE SET notes = EXCLUDED.notes, emotional_state = EXCLUDED.emotional_state, plan_followed = EXCLUDED.plan_followed, sleep_quality = EXCLUDED.sleep_quality, market_context = EXCLUDED.market_context, updated_at = now();`);
out.push("COMMIT;");
console.log(out.join("\n"));
const closedNet = trades.filter(t => !t.isOpen).reduce((s, t) => s + t.realizedPnl - t.fees, 0);
console.error(`demo-data: ${trades.length} trades (${trades.filter(t => t.isOpen).length} open), ${notes.length} day notes, ${days[0]} to ${lastDay}, result after fees ${closedNet.toFixed(2)} USDT`);
