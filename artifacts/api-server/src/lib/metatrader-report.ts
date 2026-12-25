import { wallToUtc } from "./user-time.ts";
import { hash, type TradeDraft } from "./round-trips.ts";
import type { Note, RowIssue } from "./trade-file.ts";

/**
 * Reads a MetaTrader 4 or 5 account report saved as HTML.
 * MT4: Account History → Save as Report ("Closed Transactions" and "Open Trades").
 * MT5: History → Report → HTML ("Positions" and "Open Positions").
 *
 * Each closed position becomes one trade. Sizes stay in lots, prices in the symbol's own quote,
 * money (profit, swap, commission) in the account's currency; the import route turns that into
 * dollars. Times in the report are the broker's server time, read in the zone given.
 */

export interface MtReport {
  version: 4 | 5;
  account: string | null;
  /** Deposit currency as the report writes it, e.g. USD, USC (cents), EUR. */
  currency: string;
  trades: TradeDraft[];
  issues: RowIssue[];
  notes: Note[];
  /** Rows that are not trades: deposits, cancelled orders. */
  skipped: number;
}

/** True when the text looks like a MetaTrader HTML report. */
export function isMtReport(text: string): boolean {
  const head = text.slice(0, 200_000);
  return /<table/i.test(head) && (/Closed Transactions/i.test(head) || /Trade History Report/i.test(head) || (/>\s*Positions\s*</i.test(head) && />\s*Deals\s*</i.test(head)));
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " ", "#160": " ", "#39": "'" };
const clean = (html: string) => html.replace(/<[^>]*>/g, "").replace(/&(#?\w+);/g, (m, e) => ENTITIES[e] ?? m).replace(/\s+/g, " ").trim();

/** Table rows as cell texts. Hidden cells (MT5 pads rows with them) are dropped; others repeat for their colspan. */
function rows(html: string): string[][] {
  const out: string[][] = [];
  for (const tr of html.matchAll(/<tr\b[^>]*>([\s\S]*?)(?=<tr\b|<\/table|$)/gi)) {
    const cells: string[] = [];
    for (const td of tr[1].matchAll(/<t[dh]\b([^>]*)>([\s\S]*?)(?=<t[dh]\b|<\/tr|$)/gi)) {
      if (/class\s*=\s*["']?[^"'>]*\bhidden\b/i.test(td[1])) continue;
      const span = Math.min(Number(/colspan\s*=\s*["']?(\d+)/i.exec(td[1])?.[1] ?? 1), 20);
      const text = clean(td[2]);
      cells.push(text);
      for (let i = 1; i < span; i++) cells.push("");
    }
    if (cells.some(c => c)) out.push(cells);
  }
  return out;
}

const num = (s: string | undefined): number | null => {
  if (s == null) return null;
  const t = s.replace(/[\s\u00a0]/g, "").split("/")[0];
  if (!t) return 0;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};

const MT_DATE = /^(\d{4})\.(\d{2})\.(\d{2})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;
function date(s: string | undefined, zone: string): Date | null {
  const m = MT_DATE.exec((s ?? "").trim());
  if (!m) return null;
  const wall = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
  return new Date(wallToUtc(wall, zone));
}

/** "XAUUSD.m" → symbol XAUUSD, asset XAU; "US30" stays as it is. */
function symbolOf(raw: string): { symbol: string; asset: string } {
  const symbol = raw.toUpperCase().replace(/[.#_-].*$/, "").replace(/[^A-Z0-9]/g, "") || raw.toUpperCase();
  const fx = /^([A-Z]{3})(USD|USDT|EUR|GBP|JPY|CHF|CAD|AUD|NZD)$/.exec(symbol);
  return { symbol, asset: fx ? fx[1] : symbol };
}

type Section = "closed" | "open" | null;
function sectionOf(cells: string[]): Section | undefined {
  if (cells.filter(Boolean).length !== 1) return undefined;
  const t = cells.find(Boolean)!.toLowerCase().replace(/:$/, "");
  if (t === "closed transactions" || t === "positions") return "closed";
  if (t === "open trades" || t === "open positions") return "open";
  return null; // another section (orders, deals, working orders, summary…)
}

export function readMtReport(html: string, zone: string): MtReport {
  const text = html.replace(/^\uFEFF/, "");
  const version: 4 | 5 = /Trade History Report/i.test(text) || />\s*Deals\s*</i.test(text) ? 5 : 4;
  const head = clean(text.slice(0, 20_000));
  const account = /Account:\s*(\d+)/i.exec(head)?.[1] ?? null;
  const currency = (/Currency:\s*([A-Z]{3})/i.exec(head)?.[1]
    ?? /Account:\s*\d+\s*\(([A-Z]{3})/i.exec(head)?.[1] ?? "USD").toUpperCase();
  const report: MtReport = { version, account, currency, trades: [], issues: [], notes: [], skipped: 0 };

  let section: Section = null;
  let col: Record<string, number> | null = null;
  const all = rows(text);
  all.forEach((cells, line) => {
    const s = sectionOf(cells);
    if (s !== undefined) { section = s; col = null; return; }
    if (!section) return;
    const lower = cells.map(c => c.toLowerCase());
    if (lower.includes("type") && (lower.includes("symbol") || lower.includes("item"))) {
      const idx = (name: string, nth = 0) => lower.reduce<number[]>((a, c, i) => (c === name ? [...a, i] : a), [])[nth] ?? -1;
      col = {
        ticket: Math.max(idx("ticket"), idx("position")),
        open: Math.max(idx("open time"), idx("time")),
        close: idx("close time") >= 0 ? idx("close time") : idx("time", 1),
        type: idx("type"),
        size: Math.max(idx("size"), idx("volume")),
        symbol: Math.max(idx("item"), idx("symbol")),
        entry: idx("price"),
        exit: idx("price", 1),
        commission: idx("commission"),
        taxes: idx("taxes"),
        swap: idx("swap"),
        profit: idx("profit"),
      };
      return;
    }
    if (!col) return;
    const c = col as Record<string, number>;
    const type = (cells[c.type] ?? "").toLowerCase();
    if (type !== "buy" && type !== "sell") {
      if (type) report.skipped++;
      return;
    }
    const opened = date(cells[c.open], zone);
    const closed = section === "closed" ? date(cells[c.close], zone) : null;
    const size = num(cells[c.size]), entry = num(cells[c.entry]), exit = num(cells[c.exit]);
    const commission = num(cells[c.commission]) ?? 0, taxes = num(cells[c.taxes]) ?? 0, swap = num(cells[c.swap]) ?? 0;
    const profit = num(cells[c.profit]);
    const ticket = cells[c.ticket] ?? "";
    if (!opened || !size || !entry || (section === "closed" && (!closed || exit == null || profit == null))) {
      report.issues.push({ row: line + 1, code: "mt_row", value: ticket || cells.join(" ").slice(0, 60) });
      return;
    }
    const { symbol, asset } = symbolOf(cells[c.symbol] ?? "");
    const isOpen = section === "open";
    report.trades.push({
      key: "mt:" + hash(account ?? "", ticket || `${symbol}|${opened.getTime()}|${size}|${entry}`),
      timestamp: opened,
      closedAt: isOpen ? null : closed,
      exchange: "metatrader",
      instrumentType: "futures",
      asset, symbol,
      direction: type,
      positionSize: size,
      entryPrice: entry,
      exitPrice: isOpen ? null : exit,
      // Commission and taxes are costs (written negative); swap is part of the position's result.
      fees: -(commission + taxes),
      realizedPnl: isOpen ? null : profit! + swap,
      leverage: 1,
      marginUsed: null,
      remarks: ticket ? `MT${version} ticket ${ticket}` : null,
      isOpen,
    });
  });
  if (report.trades.length) report.notes.push({ code: "mt_server_time", count: report.trades.length, value: zone });
  return report;
}
