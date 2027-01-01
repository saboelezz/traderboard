import { createContext, Fragment, useContext, useState, useEffect, ReactNode } from "react";
import { langHere, thisPage } from "./address";
import { firstLang, type Lang } from "./languages";
import { inWords, loadLang, othersIn, setSayLang, worded } from "./say";

export type { Lang };

/**
 * The shared texts, t("..."), in English. Every other language has them in a file of its own, i18n-<language>.ts, which comes with
 * the rest of what it says (lib/words); French and Portuguese have them among their sentences (inWords in say.ts).
 */
const T = {
  en: {
    appName: "TraderBoard",
    nav: {
      review: "Review",
      tabHome: "Home", tabCalendar: "Calendar", tabTrades: "Trades", tabBehavior: "Behavior", tabMenu: "Menu",
      dashboard: "Dashboard", calendar: "Calendar", heatmaps: "Heatmaps",
      strategies: "Strategies", myStrategy: "My Strategy", assets: "Assets", myData: "My Data",
      trades: "Trades", behavior: "Behavior", risk: "Risk", 
      pnl: "Profit & Loss", statements: "Statements", cashFlow: "Cash Flow", trends: "Trends", reports: "Reports",
      payments: "Money In & Out", news: "News", fundamentals: "Market Fundamentals", research: "Research", library: "Research library", about: "About", feedback: "Feedback", admin: "Admin",
      import: "Import", sourceHealth: "Source Health", settings: "Settings",
      positions: "Open Trades", backtest: "Rule Test", plans: "Plans",
      collapse: "Collapse sidebar", expand: "Expand sidebar",
      results: "Results", improve: "Improve", money: "Money", market: "Market", more: "More", signOut: "Sign out"
    },
    lang: { en: "English", tr: "Türkçe", es: "Español", ar: "العربية", zh: "中文", ru: "Русский", ko: "한국어" },
    dashboard: {
      tabs: {
        overview: "Overview",
        chart: "Chart",
      },
      netPnl: "Net PnL", winRate: "Win Rate",
      disciplineSignal: "Discipline Signal", daysTraded: "days traded",
      yearView: "Year", monthView: "Month",
      topMistakes: "Top Mistakes", bestPatterns: "Best Patterns",
      onPlan: "On-plan", slipping: "Slipping", offPlan: "Off-plan",
      noTrades: "No trades this month.",
    },
    evidence: {
      title: "What your trades show",
      scoreNote: "100 means no sign of either bias. Two things count equally: letting go of losers, and risk after losses. Profit and win rate do not affect the score.",
      noScore: "Not enough data for a score",
      likelyRange: "Likely range",
      points: "Points",
      notScored: "Shown for information, not scored.",
      evenIs50: "50% would mean no difference.",
      needTrades: "Needs more closed trades over at least 10 days.",
      needDays: "Needs more days with trades both early and late.",
      afterLoss: "Losses:", afterWin: "Wins:",
      noStudy: "We found no study that tests this directly.",
      missingClose: "closed trades have no close time, so holding time and after-loss behavior can't be measured for them. Add a close_time column to your CSV.",
      status: { detected: "Bias found", opposite: "Opposite pattern", minimal: "No strong bias", inconclusive: "Unclear so far", insufficient_data: "Needs data" },
      loss_holding: {
        name: "Holding losing trades longer",
        meaning: "of the time, a losing trade was held longer than a winning one.",
        study: "In a study of US brokerage accounts, on days people sold, the average account closed 57% of its gains but only 36% of its losses. Wide stops can also cause this pattern, so check your plan first.",
        opposite: "Cuts losers faster",
      },
      size_later_in_day: {
        name: "Bigger trades later in the day, after an early loss",
        meaning: "of the time, later trades were bigger on days that started with a loss.",
        study: "Chicago futures traders took more afternoon risk after morning losses. Taiwan options traders did so after morning gains. People differ, so this compares you with yourself.",
        opposite: "Bigger after early gains",
      },
      size_after_loss: {
        name: "Bigger trade right after a loss",
        meaning: "of the time, the trade after a loss was bigger than the trade after a win.",
        study: "In lab tests people usually took less risk after a closed loss, and racing bettors also played safer. Raising size after losses would be unusual.",
        opposite: "Bigger after wins",
      },
      reentry_speed: {
        name: "Re-entering faster after a loss",
        meaning: "of the time, you re-entered faster after a loss than after a win.",
        study: "Often called revenge trading. It is shown so you can judge it yourself.",
        detected: "Faster after losses", opposite: "Slower after losses",
      },
      tips: {
        letting_go: "What helped in a controlled experiment: setting an automatic stop-loss when entering the trade. Reminders alone did not help.",
        risk_after_loss: "Decide your size and leverage limits before the session. When US currency traders' leverage was capped by regulation, losses of high-leverage traders fell by 40%.",
      },
      profiles: {
        holds_losers: { name: "Holds losers", text: "You keep losing trades open longer than winning ones, by more than chance explains." },
        raises_risk_after_losses: { name: "Raises risk after losses", text: "Your trades get bigger after losses, by more than chance explains." },
        both: { name: "Holds losers and raises risk", text: "You keep losers open longer, and your trades get bigger after losses." },
        more_risk_after_wins: { name: "Takes more risk after wins", text: "Your trades get bigger after wins than after losses. Studies call this the house money effect." },
        no_strong_bias: { name: "No strong bias found", text: "Your data is enough to rule out a large bias in the areas measured." },
        not_enough_evidence: { name: "No clear pattern yet", text: "Your results so far could be chance. More trades or a longer period will make this clearer." },
        not_enough_data: { name: "Not enough data yet", text: "Choose a longer period, or import more closed trades with open and close times." },
      },
      result: {
        name: "Is your result skill or luck?",
        profit_beyond_luck: "Your profit is larger than luck would usually explain.",
        loss_beyond_luck: "Your losses are larger than bad luck would usually explain.",
        not_distinguishable_from_luck: "Your result so far can't be told apart from luck.",
        insufficient_data: "Needs at least 20 closed trades over 10 days.",
        perTrade: "Average per trade after fees",
        fees: "You made money before fees, but fees turned it into a loss.",
        study: "In Taiwan, fewer than 1% of day traders could reliably earn abnormal returns after fees. In the US, the most active households earned 11.4% a year while the market returned 17.9%.",
      },
    },
    behavior: {
      subtitle: "Your trading habits, measured against your own history.",
      periods: { "7d": "7D", "30d": "30D", "3m": "3M", "1y": "1Y", all: "All Time" },
      report: "Behavioral Report", patterns: "Detected Patterns",
      tagAttribution: "Tag Attribution", signals: "Trading Results",
      hourly: "24-Hour Activity", holdTime: "Average Hold Time",
      winners: "Winners", losers: "Losers", hours: "hrs",
      tradesLabel: "trades", avgPnl: "avg P&L", winRateLabel: "win rate",
      revenge: "Revenge Rate", overtrading: "Overtrading",
      profitFactor: "Profit Factor", expectancy: "Expectancy",
      noData: "No trade data for this period.",
      hourlyNote: "Average P&L and trade count per hour of day (your time)",
      holdNote: "Median holding time, from trades with a close time",
      winHold: "Winners held", lossHold: "Losers held",
      edgeAmplifier: "Edge amplifier", costlyHabit: "Costly habit", neutral: "Neutral",
      archetype: "Trader Profile",
      archetypeSubtitle: "Classification based on your trading frequency, leverage usage, and instrument mix",
      traits: "Traits",
      streaks: "Streak Analysis",
      streaksSubtitle: "Win/loss streak patterns and P&L decay by streak position",
      longestWin: "Longest Win Streak",
      longestLoss: "Longest Loss Streak",
      avgWinStreak: "Avg Win Streak",
      avgLossStreak: "Avg Loss Streak",
      streakPosition: "Streak Position",
      afterWinStreak: "Next trade after 2+ wins",
      afterLossStreak: "Next trade after 2+ losses",
      emotionalCorrelation: "Emotional-P&L Correlation",
      emotionalSubtitle: "How your logged mood, sleep, and plan adherence correlate with trading performance",
      emotion: "Mood",
      sleep: "Sleep",
      planAdherence: "Plan Adherence",
      followed: "Followed",
      deviated: "Deviated",
      journaledDays: "Journaled Days",
      coverage: "Coverage",
      noJournalData: "No journal entries found — log your mood and sleep in the Day View to unlock emotional correlations.",
      consistency: "Trade Tagging",
      consistencySubtitle: "How often you tag your trades",
      tagRate: "Tag Rate",
      weeklyTagging: "Weekly Tagging",
      topTags: "Top Tags",
      heatmap: "Profitability Heatmap",
      heatmapSubtitle: "Average P&L by day of week and hour (your time)",
      scoreTrend: "Behavior Score Trend",
      scoreTrendSubtitle: "Weekly behavior score over time",
    },
    common: {
      loading: "Loading…", noData: "No data",
      darkMode: "Dark Mode", lightMode: "Light Mode",
    },
    trades: {
      subtitle: "View and filter your complete trading history.",
      asset: "Asset", searchAsset: "Search a coin",
      exchange: "Exchange", allExchanges: "All exchanges",
      date: "Date", symbol: "Symbol", direction: "Direction",
      size: "Size", entryExit: "Entry / exit", leverage: "Leverage", pnl: "PnL", fees: "Fees",
      noResults: "No trades found matching your filters.",
      previous: "Previous", next: "Next",
      duration: "Duration", open: "Open",
      filters: "Filters", showFilters: "Show Filters", hideFilters: "Hide Filters",
      clearFilters: "Clear all",
      allDirections: "All directions", long: "Long", short: "Short",
      allTypes: "All types", spot: "Spot", futures: "Futures", options: "Options",
      leverageRange: "Leverage Range", leverageMin: "Min", leverageMax: "Max",
      pnlRange: "P&L Range", pnlMin: "Min ($)", pnlMax: "Max ($)",
      dateRange: "Date Range", dateFrom: "From", dateTo: "To",
      tags: "Tags", tagsPlaceholder: "Filter by tags (comma-separated)",
      narrativeTitle: "Activity Summary",
      narrativeLoading: "Generating summary...",
      pivotChart: "Trade Analytics",
      pivotBy: "Group by",
      pivotAsset: "Asset", pivotDirection: "Direction", pivotDay: "Day",
      pivotLeverage: "Leverage", pivotDuration: "Duration",
      activeFilters: "active filters",
      instrumentType: "Type",
      statNetPnl: "Net P&L", statWinRate: "Win rate", statTrades: "Trades",
      chartPnl: "P&L",
      bucketLong: "Long", bucketShort: "Short",
      bucketOpen: "Open", bucketUnknown: "Unknown",
      bucket1x: "1x", bucket2to5x: "2-5x", bucket6to20x: "6-20x", bucket20xPlus: "20x+",
      bucketUnder1h: "<1h", bucket1to24h: "1-24h", bucket1dPlus: "1d+",
      durationNote: "Duration is approximate when exit timestamp is unavailable.",
    },
    timeRange: {
      "7d": "7D", "30d": "30D", "3m": "3M", "6m": "6M", "1y": "1Y",
      ytd: "YTD", all: "All", custom: "Custom Range",
    },
    settings: {
      title: "Settings", subtitle: "Manage your application preferences and alert thresholds.",
      general: "General Preferences", generalDesc: "Update your display and localization settings.",
      theme: "Theme", themeLight: "Light", themeDark: "Dark", themeHigh: "High Contrast",
      language: "Language", currency: "Display Currency",
      pnlAlert: "Unrealized PnL Alert Threshold (Optional)",
      pnlAlertDesc: "Get notified when a position hits this negative amount.",
      privacyMode: "Privacy Mode", privacyDesc: "Hide sensitive balance and PnL numbers across the app.",
      saving: "Saving...", save: "Save Settings",
      saved: "Settings Saved", savedDesc: "Your preferences have been updated.",
      error: "Error", errorDesc: "Failed to save settings.",
    },
    sourceHealth: {
      title: "System Health", subtitle: "Monitor connection status to exchanges and data sources.",
      systemIs: "System is", lastChecked: "Last checked:",
      status: "Status", latency: "Latency", delay: "Delay", realtime: "Real-time", primary: "Primary",
    },
    dayview: {
      summary: "Day Summary", netPnl: "Net P&L after fees", feesPaid: "Fees", journal: "Daily Journal",
      tradeEvidence: "Trade Evidence", tagHint: "Tag each trade to compare results by tag",
      mistakesDetected: "Mistakes you tagged",
      disclaimer: "For educational purposes only — not financial advice.",
      noTrades: "No trades recorded on this day.",
      noTradesAdd: "No trades recorded on this day.",
      onlyOpen: "Only open trades on this day. Results appear here once they are closed.",
      moodLabel: "How did you feel going in?", sleepLabel: "Sleep quality",
      planLabel: "Followed trading plan", marketLabel: "Market context", notesLabel: "Notes",
      notesPlaceholder: "What happened today? What would you do differently? What went well?",
      marketPlaceholder: "e.g. interest rate day, choppy open, strong trend…",
      saveJournal: "Save journal", saving: "Saving…", journalSaved: "Journal saved",
      entry: "Entry:", exit: "Exit:",
      done: "Done", addTag: "+ Tag", customTag: "custom tag",
      focused: "Focused", confident: "Confident", neutral: "Neutral",
      distracted: "Distracted", anxious: "Anxious",
      good: "Good", average: "Average", poor: "Poor",
      yes: "Yes", no: "No",
      tagError: "Failed to add tag.", journalError: "Failed to save journal.",
    },
    risk: {
      subtitle: "Understand your exposure, drawdown profile, and risk-adjusted returns.",
      maxDrawdown: "Max Drawdown",
      sharpe: "Sharpe Ratio",
      sortino: "Sortino Ratio",
      var95: "Value at Risk (95%)",
      cvar95: "Conditional VaR",
      dailySharpe: "Daily Sharpe",
      stdDev: "Std Deviation",
      avgReturn: "Avg Return",
      maxConsecLosses: "Max Consec. Losses",
      concentration: "Position Concentration",
      concentrationRisk: "Concentration Risk",
      correlation: "Asset Correlation",
      correlationDesc: "Pearson correlation of daily P&L between asset pairs. High positive correlation increases portfolio risk.",
      drawdownCurve: "Drawdown Curve",
      drawdownDesc: "How far your profit fell below its best point so far, in dollars after fees. It is not a percentage, because your account balance is not known.",
      belowPeak: "Below best point",
      topAssetExposure: "Top Asset Exposure",
      noData: "No trade data available for risk analysis.",
      periods: { "7d": "7D", "30d": "30D", "3m": "3M", "1y": "1Y", all: "All Time" },
    },
    trends: {
      subtitle: "Track your performance trajectories and identify patterns over time.",
      rollingPnl: "Rolling P&L",
      winRateTrend: "Win Rate Trend",
      avgSizeTrend: "Avg Trade Size Trend",
      dowPerformance: "Day-of-Week Performance",
      noData: "No trade data available for trend analysis.",
      cumulative: "Cumulative",
      daily: "Daily",
    },
    reports: {
      subtitle: "Generate and export performance summaries for any date range.",
      dateRange: "Date Range",
      from: "From",
      to: "To",
      generate: "Generate Report",
      exportCsv: "Export CSV",
      exportPdf: "Save as PDF",
      print: "Print Report",
      summary: "Summary",
      totalPnl: "Total P&L",
      totalFees: "Total Fees",
      winRate: "Win Rate",
      avgWinner: "Avg Winner",
      avgLoser: "Avg Loser",
      tradingDays: "Trading Days",
      bestDay: "Best Day",
      worstDay: "Worst Day",
      byAsset: "By Asset",
      dailyBreakdown: "Daily Breakdown",
      noData: "Select a date range and generate a report.",
    },
    news: {
      subtitle: "Stay informed with the latest crypto market headlines.",
      noArticles: "No news articles available at this time.",
      tracking: "Tracking your assets",
      readMore: "Read more",
      source: "Source",
      loading: "Loading news...",
    },
    calendar: {
      yearView: "Year",
      monthView: "Month",
      backToYear: "Back to Year",
      clickToZoom: "click to zoom",
      tradingDays: "trading days",
      tradesShort: "trades",
      winShort: "win",
      netShort: "net",
      fees: "fees",
      noTrades: "No trades",
      legendNone: "None",
      legendProfit: "Profit",
      legendLoss: "Loss",
      yearOverview: "Year overview",
      monthDetails: "Month details",
      winRate: "win rate",
      jumpToDay: "Click any day to open Day View",
      noTradesYear: "No trades recorded for this year yet.",
    },
  },
} as const;

type Translations = typeof T["en"];
type DeepKeys<T, Prefix extends string = ""> = T extends object
  ? { [K in keyof T & string]: DeepKeys<T[K], Prefix extends "" ? K : `${Prefix}.${K}`> }[keyof T & string]
  : Prefix;
type TKey = DeepKeys<Translations>;

function getNestedValue(obj: any, path: string): string {
  const parts = path.split(".");
  let cur = obj;
  for (const p of parts) {
    if (cur == null || typeof cur !== "object") return "";
    cur = cur[p];
  }
  return typeof cur === "string" ? cur : "";
}

interface I18nCtx {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: string) => string;
  dir: "ltr" | "rtl";
}

const I18nContext = createContext<I18nCtx>({
  lang: "en", setLang: () => {}, t: (k) => k, dir: "ltr",
});


/** The first language is loaded in main.tsx, before the page is drawn. */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(firstLang);
  setSayLang(lang);

  const setLang = (l: Lang) => {
    localStorage.setItem("tb_lang", l);
    // An address that names a language stands for that one alone, so the page opens at its other address.
    if (langHere()) { if (l !== lang) window.location.assign(thisPage(l) + window.location.search + window.location.hash); return; }
    // The page changes once the texts are here. Two quick choices: the last one counts. No connection: the page stays as it is.
    loadLang(l).then(() => { if (firstLang() === l) setLangState(l); }, () => {});
  };

  const dir: "ltr" | "rtl" = lang === "ar" ? "rtl" : "ltr";

  useEffect(() => {
    document.documentElement.dir = dir;
    document.documentElement.lang = lang;
  }, [lang, dir]);

  const t = (key: string): string => {
    const text = worded(getNestedValue(lang === "en" ? T.en : othersIn(lang).shared, key) || inWords(getNestedValue(T.en, key)) || key);
    // An Arabic sentence that opens with a Latin word still has to read right to left.
    return dir === "rtl" && /^[^\u0600-\u06ff]*[A-Za-z].*[\u0600-\u06ff]/.test(text) ? "\u200f" + text : text;
  };

  return (
    <I18nContext.Provider value={{ lang, setLang, t, dir }}>
      {/* The key redraws every page when the language changes, for text from say(). */}
      <Fragment key={lang}>{children}</Fragment>
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
