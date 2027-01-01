import { useEffect } from "react";
import { useLocation } from "wouter";
import { useI18n } from "@/lib/i18n";
import { say, when } from "@/lib/say";
import { useView } from "@/lib/view";

/**
 * What the browser calls a page: in its tab, in its history and in a bookmark. Every page of a member (SignedInApp in Members.tsx)
 * is here by the first part of its address, with the name it has in the menu. A visitor who opens an address that is not here
 * is told that there is no such page, instead of being asked to sign in.
 */
const SITE = "TraderBoard Beta";
const MENU: Record<string, string> = {
  "": "nav.dashboard", calendar: "nav.calendar", income: "nav.pnl", "cash-flow": "nav.cashFlow", trends: "nav.trends", reports: "nav.reports", trades: "nav.trades",
  positions: "nav.positions", strategies: "nav.strategies", "my-strategy": "nav.myStrategy", review: "nav.review", behavior: "nav.behavior", risk: "nav.risk", backtest: "nav.backtest",
  assets: "nav.assets", payments: "nav.payments", news: "nav.news", fundamentals: "nav.fundamentals", import: "nav.myData", health: "nav.myData", research: "nav.research",
  library: "nav.library", settings: "nav.settings", plans: "nav.plans", feedback: "nav.feedback", about: "nav.about", admin: "nav.admin",
};
const MORE: Record<string, string> = { trade: "Trade", expenses: "Expenses", habits: "Trading habits", "strategy-guide": "Trading strategies", invite: "Invite friends", newsletter: "Newsletter", contact: "Contact us", privacy: "Privacy", terms: "Terms" };
/** A day and a coin are called by their own name; the others are old addresses that lead on to a page of today. */
const PAGES = new Set([...Object.keys(MENU), ...Object.keys(MORE), "day", "coin", "strategy", "heatmaps", "check-in", "pnl-breakdown", "statements"]);

export const isPage = (path: string): boolean => PAGES.has(path.split("/")[1] ?? "");

function nameOf(path: string, t: (key: string) => string, lite: boolean): string {
  const [, page = "", which = ""] = path.split("/");
  if (!PAGES.has(page)) return say("Page not found");
  if (page === "coin") return which;
  if (page === "day") return Number.isNaN(Date.parse(which)) ? say("Page not found") : when(which, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  // In Lite the calendar and the profit and loss are one page.
  return MORE[page] ? say(MORE[page]) : t(lite && page === "calendar" ? "nav.pnl" : MENU[page] ?? "nav.dashboard");
}

/** Names the page after its address, or `own`. With null, the page itself gives its name (useFront in components/Front.tsx). */
export function usePageTitle(own?: string | null): void {
  const [path] = useLocation(), { t } = useI18n(), lite = useView() === "lite";
  const name = own === undefined ? nameOf(path, t, lite) : own;
  useEffect(() => { if (name !== null) document.title = name ? `${name} · ${SITE}` : SITE; }, [name]);
}
