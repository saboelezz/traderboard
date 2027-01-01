import { OPEN_PAGES } from "./address";
import { inExample } from "./example";
import { langOf } from "./languages";
import { clerkProxyUrl, clerkPublishableKey } from "./runtime-config";
import { someoneSignedIn } from "./signed-in";

/**
 * The files of a page travel together, before the page asks for them one after the other: those of the first page (main.tsx), those of
 * the page behind a link that the mouse, a finger or the Tab key reaches, and quietly those that most people open next.
 * All of this only saves time. A page that is missing in these lists opens just the same.
 */

/** Which file draws the page at an address, by the first part of the address. */
const PAGES: Record<string, string> = {
  "": "pages/Dashboard", calendar: "pages/Calendar", income: "pages/PnlBreakdown", "cash-flow": "pages/CashFlow", expenses: "pages/Expenses", trends: "pages/Trends", reports: "pages/Reports",
  trades: "pages/Trades", trade: "pages/TradeView", positions: "pages/Positions", strategies: "pages/Strategies", "my-strategy": "pages/MyStrategy", review: "pages/Review", day: "pages/DayView",
  behavior: "pages/Behavior", risk: "pages/Risk", backtest: "pages/Backtest", assets: "pages/Assets", payments: "pages/Payments", coin: "pages/CoinPage", news: "pages/News", fundamentals: "pages/Fundamentals",
  import: "pages/Import", health: "pages/SourceHealth", research: "pages/Research", habits: "pages/Research", library: "pages/Library", "strategy-guide": "pages/StrategyGuide", about: "pages/About", newsletter: "pages/Newsletter", contact: "pages/Contact", privacy: "pages/Legal", terms: "pages/Legal",
  settings: "pages/Settings", plans: "pages/Plans", invite: "pages/InviteFriends", feedback: "pages/Feedback", admin: "pages/Admin",
};
/** Where Lite (lib/view.ts) has a page of its own at the same address. */
const LITE: Record<string, string> = { "": "lite/LiteDashboard", calendar: "lite/LiteProfit", income: "lite/LiteProfit", trades: "lite/LiteTrades", behavior: "lite/LiteBehavior", assets: "lite/LiteAssets", news: "lite/LiteNews" };
/** What a visitor may open. */
const VISITORS: Record<string, string> = { ...Object.fromEntries(OPEN_PAGES.map(p => [p, PAGES[p]])), "": "pages/Landing", "what-you-get": "pages/WhatYouGet", habits: "pages/Habits" };

/** The files each of them needs beside the program itself, by their number in `files`. The build writes them here ("together" in scripts/first-load.ts). */
interface Files { files: string[]; pages: Record<string, number[]> }
declare const __PAGE_FILES__: Files;
const FILES: Files = import.meta.env.PROD ? __PAGE_FILES__ : { files: [], pages: {} };

const home = import.meta.env.BASE_URL;
/** The first part of an address: "trade" of /trade/12, and "library" of /ar/library. */
export const pageOf = (path: string): string => path.slice(home.length).split("/")[langOf(path.slice(home.length - 1)) ? 1 : 0] ?? "";
/** Someone who sees the members' pages: signed in on this device, or looking at an example. */
export const member = inExample || someoneSignedIn(document.cookie);
const lite = (): boolean => { try { return localStorage.getItem(inExample ? "tb_view_example" : "tb_view") === "lite"; } catch { return false; } };

const asked = new Set<number>();
function bring(name: string | undefined, calm = false): void {
  for (const file of (name && FILES.pages[name]) || []) {
    if (asked.has(file)) continue;
    asked.add(file);
    const link = document.createElement("link");
    Object.assign(link, { rel: "modulepreload", crossOrigin: "", href: home + FILES.files[file], ...(calm && { fetchPriority: "low" }) });
    document.head.append(link);
  }
}
export function ahead(path: string, calm?: boolean): void {
  const page = pageOf(path);
  if (!member) return bring(VISITORS[page], calm);
  bring("Members", calm);
  bring((lite() && LITE[page]) || PAGES[page], calm);
}

/**
 * The sign-in service has an address of its own, written in its key. Getting through to it takes a slow line three rounds, so that starts
 * at once for whoever cannot do without it: one way for its program, one for its answers.
 */
export function meetSignIn(): void {
  try {
    const host = clerkProxyUrl ? "" : atob(clerkPublishableKey.split("_")[2]).replace("$", "");
    for (const crossOrigin of host ? ["anonymous", null] : []) document.head.append(Object.assign(document.createElement("link"), { rel: "preconnect", crossOrigin, href: `https://${host}` }));
  } catch { /* the program finds its own way there */ }
}

const reached = (e: Event) => { const link = e.target instanceof Element && e.target.closest("a"); if (link && link.origin === window.location.origin) ahead(link.pathname); };
document.addEventListener("pointerover", reached, { passive: true });
document.addEventListener("focusin", reached);

/**
 * Once the first page stands: what most people open next, while nobody is waiting. For a visitor that is the example, for a member the
 * other pages of the bar on a phone. Not on a slow line, and not for someone who saves data.
 */
export function quietly(): void {
  const line = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  // Some browsers do not say how fast the line is; the time it has taken up to here does.
  if (line?.saveData || (line?.effectiveType ?? "4g") !== "4g" || performance.now() > 2000) return;
  setTimeout(() => {
    if (member) ["/calendar", "/trades", "/behavior"].forEach(p => ahead(home + p.slice(1), true));
    else ["Members", PAGES[""]].forEach(p => bring(p, true));
  }, 4000);
}
