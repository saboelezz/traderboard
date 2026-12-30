import { createContext, Fragment, useContext, useState, useEffect, ReactNode } from "react";
import { loadLang, setSayLang, worded } from "./say";
import ko from "./i18n-ko";
import tr from "./i18n-tr";
import { EXTRA, fillMissing } from "./i18n-extra";

/** English, Arabic and Turkish are the site's own languages: every text is written in all three. The others fall back to English for new texts. */
export type Lang = "en" | "ar" | "tr" | "es" | "zh" | "ru" | "ko";
/**
 * The languages people can choose. Spanish, Chinese, Russian and Korean are hidden since 2026-12-30: their texts stay in the code.
 * To show one again, add it here and name it in WhatYouGet.tsx and PlanCards.tsx.
 */
export const LANGS: Lang[] = ["en", "ar", "tr"];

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
      exchange: "Exchange", allExchanges: "All Exchanges",
      date: "Date", symbol: "Symbol", direction: "Direction",
      size: "Size", entryExit: "Entry / Exit", leverage: "Leverage", pnl: "PnL", fees: "Fees",
      noResults: "No trades found matching your filters.",
      previous: "Previous", next: "Next",
      duration: "Duration", open: "Open",
      filters: "Filters", showFilters: "Show Filters", hideFilters: "Hide Filters",
      clearFilters: "Clear All",
      allDirections: "All Directions", long: "Long", short: "Short",
      allTypes: "All Types", spot: "Spot", futures: "Futures", options: "Options",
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
      statNetPnl: "Net P&L", statWinRate: "Win Rate", statTrades: "Trades",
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
      marketPlaceholder: "e.g. FOMC day, choppy open, strong trend...",
      saveJournal: "Save Journal", saving: "Saving…", journalSaved: "Journal saved",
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
  ar: {
    risk: {
      drawdownDesc: "كم انخفض ربحك عن أعلى نقطة وصل إليها، بالدولار وبعد الرسوم. لا نعرضه بالنسبة المئوية لأن رصيد حسابك غير معروف لنا.",
      belowPeak: "أقل من أعلى نقطة",
    },
    appName: "ترايدر بورد",
    nav: {
      review: "المراجعة",
      tabHome: "الرئيسية", tabCalendar: "التقويم", tabTrades: "الصفقات", tabBehavior: "السلوك", tabMenu: "القائمة",
      dashboard: "لوحة التحكم", calendar: "التقويم", heatmaps: "خرائط حرارية",
      strategies: "الاستراتيجيات", myStrategy: "استراتيجيتي", assets: "الأصول", myData: "بياناتي",
      trades: "الصفقات", behavior: "السلوك", risk: "المخاطر",
      pnl: "الأرباح والخسائر", statements: "القوائم المالية", cashFlow: "التدفق النقدي", payments: "الأموال الداخلة والخارجة", feedback: "رأيك", trends: "الاتجاهات", reports: "التقارير",
      news: "الأخبار", fundamentals: "أساسيات السوق", research: "الأبحاث", library: "مكتبة الأبحاث", about: "عن TraderBoard", admin: "الإدارة",
      import: "استيراد", sourceHealth: "سلامة البيانات", settings: "الإعدادات",
      positions: "الصفقات المفتوحة", backtest: "اختبار القواعد", plans: "الباقات",
      collapse: "طي الشريط", expand: "توسيع الشريط",
      results: "النتائج", improve: "تحسين الأداء", money: "الأموال", market: "السوق", more: "المزيد", signOut: "تسجيل الخروج"
    },
    lang: { en: "English", es: "Español", ar: "العربية", zh: "中文", ru: "Русский", ko: "한국어" },
    dashboard: {
      tabs: {
        overview: "نظرة عامة",
        chart: "رسم بياني",
      },
      netPnl: "صافي الربح", winRate: "نسبة النجاح",
      disciplineSignal: "إشارة الانضباط", daysTraded: "أيام تداول",
      yearView: "سنة", monthView: "شهر",
      topMistakes: "أبرز الأخطاء", bestPatterns: "أفضل الأنماط",
      onPlan: "وفق الخطة", slipping: "انزلاق", offPlan: "خارج الخطة",
      noTrades: "لا توجد صفقات هذا الشهر.",
    },
    evidence: {
      title: "وش تقول صفقاتك",
      scoreNote: "100 تعني أنه لم يظهر أي من الانحيازين. يُحسب أمران بالتساوي: ترك الصفقات الخاسرة، والمخاطرة بعد الخسارة. الربح ونسبة النجاح لا يؤثران في الدرجة.",
      noScore: "لا توجد بيانات كافية لحساب الدرجة",
      likelyRange: "المدى المرجّح",
      points: "النقاط",
      notScored: "للاطلاع فقط، ولا تدخل في الدرجة.",
      evenIs50: "50% تعني عدم وجود فرق.",
      needTrades: "نحتاج إلى صفقات مغلقة أكثر، على 10 أيام على الأقل.",
      needDays: "نحتاج إلى أيام أكثر فيها صفقات مبكرة ومتأخرة.",
      afterLoss: "خسائر:", afterWin: "أرباح:",
      noStudy: "لم نجد دراسة تختبر هذا السلوك مباشرةً.",
      missingClose: "صفقة مغلقة بدون وقت إغلاق، لذلك لا يمكن قياس مدة الاحتفاظ أو السلوك بعد الخسارة فيها. أضف عمود close_time إلى ملف CSV.",
      status: { detected: "يوجد انحياز", opposite: "النمط المعاكس", minimal: "لا يوجد انحياز قوي", inconclusive: "غير واضح بعد", insufficient_data: "يحتاج إلى بيانات" },
      loss_holding: {
        name: "التمسك بالصفقات الخاسرة مدة أطول",
        meaning: "من المرات كانت الصفقة الخاسرة مفتوحة مدة أطول من الرابحة.",
        study: "في دراسة على حسابات وساطة أمريكية، وفي أيام البيع، أغلق الحساب المتوسط 57% من صفقاته الرابحة و36% فقط من الخاسرة. قد ينتج هذا النمط أيضًا عن وقف خسارة بعيد، فراجع خطتك أولًا.",
        opposite: "يغلق الخاسرة أسرع",
      },
      size_later_in_day: {
        name: "صفقات أكبر لاحقًا في اليوم بعد خسارة مبكرة",
        meaning: "من المرات كانت الصفقات اللاحقة أكبر في الأيام التي بدأت بخسارة.",
        study: "زاد متداولو العقود الآجلة في شيكاغو مخاطرتهم بعد الظهر عقب خسائر الصباح، بينما زادها متداولو الخيارات في تايوان عقب الأرباح. الناس مختلفون، لذلك نقارنك بنفسك.",
        opposite: "أكبر بعد الأرباح المبكرة",
      },
      size_after_loss: {
        name: "صفقة أكبر بعد الخسارة مباشرةً",
        meaning: "من المرات كانت الصفقة التالية لخسارة أكبر من التالية لربح.",
        study: "في التجارب المعملية قلّل الناس عادةً المخاطرة بعد خسارة محققة، وكذلك فعل المراهنون في سباقات الخيل. لذلك فإن زيادة الحجم بعد الخسارة سلوك غير معتاد.",
        opposite: "أكبر بعد الأرباح",
      },
      reentry_speed: {
        name: "الرجوع للسوق أسرع بعد الخسارة",
        meaning: "من المرات رجعت بعد الخسارة أسرع مما ترجع بعد الربح.",
        study: "يُسمّى غالبًا التداول الانتقامي. نعرضه لتحكم عليه بنفسك.",
        detected: "أسرع بعد الخسائر", opposite: "أبطأ بعد الخسائر",
      },
      tips: {
        letting_go: "ما نجح في تجربة مضبوطة: تحديد أمر وقف خسارة تلقائي عند فتح الصفقة. التذكير وحده لم يفد.",
        risk_after_loss: "حدّد حجم الصفقة وسقف الرافعة قبل بدء الجلسة. عندما حُدّدت الرافعة تنظيميًا لمتداولي العملات في أمريكا، انخفضت خسائر أصحاب الرافعة العالية بنسبة 40%.",
      },
      profiles: {
        holds_losers: { name: "يتمسك بالخاسرة", text: "تُبقي الصفقات الخاسرة مفتوحة مدة أطول من الرابحة، بفارق أكبر مما تفسره المصادفة." },
        raises_risk_after_losses: { name: "يزيد المخاطرة بعد الخسارة", text: "يكبر حجم صفقاتك بعد الخسائر، بفارق أكبر مما تفسره المصادفة." },
        both: { name: "يتمسك بالخاسرة ويزيد المخاطرة", text: "تُبقي الصفقات الخاسرة مدة أطول، ويكبر حجم صفقاتك بعد الخسائر." },
        more_risk_after_wins: { name: "يزيد المخاطرة بعد الأرباح", text: "صفقاتك بعد الأرباح أكبر منها بعد الخسائر. تسميه الدراسات «أثر اللعب بمال الربح»." },
        no_strong_bias: { name: "لا يوجد انحياز قوي", text: "بياناتك كافية لاستبعاد انحياز كبير في الجوانب المقاسة." },
        not_enough_evidence: { name: "لا يوجد نمط واضح بعد", text: "قد تكون نتائجك حتى الآن مصادفة. المزيد من الصفقات أو فترة أطول سيوضح الصورة." },
        not_enough_data: { name: "لا توجد بيانات كافية بعد", text: "اختر فترة أطول، أو استورد المزيد من الصفقات المغلقة مع وقتي الفتح والإغلاق." },
      },
      result: {
        name: "هل نتيجتك مهارة أو حظ؟",
        profit_beyond_luck: "ربحك أكبر مما يفسره الحظ عادةً.",
        loss_beyond_luck: "خسائرك أكبر مما يفسره سوء الحظ عادةً.",
        not_distinguishable_from_luck: "لا يمكن حتى الآن تمييز نتيجتك عن الحظ.",
        insufficient_data: "نحتاج إلى 20 صفقة مغلقة على الأقل على مدى 10 أيام.",
        perTrade: "المتوسط لكل صفقة بعد الرسوم",
        fees: "ربحت قبل الرسوم، لكن الرسوم حوّلت الربح إلى خسارة.",
        study: "في تايوان، استطاع أقل من 1% من المتداولين اليوميين تحقيق عوائد غير اعتيادية بانتظام بعد الرسوم. وفي أمريكا حققت الأسر الأكثر تداولًا 11.4% سنويًا مقابل 17.9% للسوق.",
      },
    },
    behavior: {
      subtitle: "عاداتك في التداول مقيسة بتاريخك أنت.",
      periods: { "7d": "7 أيام", "30d": "30 يومًا", "3m": "3 أشهر", "1y": "سنة", all: "منذ البداية" },
      report: "التقرير السلوكي", patterns: "الأنماط المكتشفة",
      tagAttribution: "النتيجة حسب الوسوم", signals: "نتائج التداول",
      hourly: "النشاط خلال اليوم", holdTime: "متوسط مدة الاحتفاظ",
      winners: "رابحة", losers: "خاسرة", hours: "ساعة",
      tradesLabel: "صفقات", avgPnl: "متوسط النتيجة", winRateLabel: "نسبة النجاح",
      revenge: "العودة سريعًا بعد الخسارة", overtrading: "الإفراط في التداول",
      profitFactor: "معامل الربح", expectancy: "متوسط الصفقة",
      noData: "لا توجد بيانات صفقات لهذه الفترة.",
      hourlyNote: "متوسط النتيجة وعدد الصفقات لكل ساعة (بتوقيتك)",
      holdNote: "متوسط مدة الاحتفاظ حسب نتيجة الصفقة",
      winHold: "مدة الصفقات الرابحة", lossHold: "مدة الصفقات الخاسرة",
      edgeAmplifier: "مُعزِّز الميزة", costlyHabit: "عادة مكلفة", neutral: "محايد",
    },
    common: {
      loading: "جارٍ التحميل…", noData: "لا توجد بيانات",
      darkMode: "الوضع الداكن", lightMode: "الوضع الفاتح",
    },
    trades: {
      subtitle: "سجل تداولك الكامل، مع الفلاتر.",
      asset: "العملة", searchAsset: "ابحث عن عملة",
      exchange: "المنصة", allExchanges: "كل المنصات",
      date: "التاريخ", symbol: "الرمز", direction: "الاتجاه",
      size: "الحجم", entryExit: "الدخول / الخروج", leverage: "الرافعة", pnl: "النتيجة", fees: "الرسوم",
      noResults: "لا توجد صفقات تطابق الفلاتر.",
      previous: "السابق", next: "التالي",
    },
    timeRange: {
      "7d": "7 أيام", "30d": "30 يومًا", "3m": "3 أشهر", "6m": "6 أشهر", "1y": "سنة",
      ytd: "منذ بداية العام", all: "الكل", custom: "نطاق مخصص",
    },
    settings: {
      title: "الإعدادات", subtitle: "إدارة تفضيلات التطبيق وحدود التنبيه.",
      general: "التفضيلات العامة", generalDesc: "تحديث إعدادات العرض والمنطقة.",
      theme: "المظهر", themeLight: "فاتح", themeDark: "داكن", themeHigh: "تباين عالٍ",
      language: "اللغة", currency: "عملة العرض",
      pnlAlert: "حد التنبيه للخسارة غير المحققة (اختياري)",
      pnlAlertDesc: "يصلك تنبيه عندما تبلغ خسارة صفقة هذا المبلغ.",
      privacyMode: "وضع الخصوصية", privacyDesc: "إخفاء الأرقام الحساسة في التطبيق.",
      saving: "جارٍ الحفظ…", save: "حفظ الإعدادات",
      saved: "حُفظت الإعدادات", savedDesc: "حُدّثت تفضيلاتك.",
      error: "خطأ", errorDesc: "تعذّر حفظ الإعدادات.",
    },
    sourceHealth: {
      title: "حالة الخدمة", subtitle: "مراقبة حالة الاتصال بالمنصات ومصادر البيانات.",
      systemIs: "النظام", lastChecked: "آخر فحص:",
      status: "الحالة", latency: "زمن الاستجابة", delay: "التأخير", realtime: "مباشر", primary: "أساسي",
    },
    dayview: {
      summary: "ملخص اليوم", netPnl: "صافي الربح بعد الرسوم", feesPaid: "الرسوم", journal: "المذكرة اليومية",
      tradeEvidence: "ملاحظات الصفقات", tagHint: "أضف وسمًا لكل صفقة لمقارنة النتائج حسب الوسم",
      mistakesDetected: "أخطاء وسمتها بنفسك",
      disclaimer: "للتعلّم فقط، وليس نصيحة مالية.",
      noTrades: "لا توجد صفقات في هذا اليوم.",
      noTradesAdd: "لا توجد صفقات مسجّلة في هذا اليوم.",
      onlyOpen: "صفقات هذا اليوم ما زالت مفتوحة. تظهر النتائج هنا بعد إغلاقها.",
      moodLabel: "كيف كانت نفسيتك عند الدخول؟", sleepLabel: "جودة النوم",
      planLabel: "الالتزام بخطة التداول", marketLabel: "حالة السوق", notesLabel: "ملاحظات",
      notesPlaceholder: "وش صار اليوم؟ وش كنت بتغيّر؟ ووش كان زين؟",
      marketPlaceholder: "مثال: يوم قرار الفائدة، افتتاح متذبذب، اتجاه قوي…",
      saveJournal: "حفظ المذكرة", saving: "جارٍ الحفظ…", journalSaved: "حُفظت المذكرة",
      entry: "دخول:", exit: "خروج:",
      done: "تم", addTag: "+ وسم", customTag: "وسم مخصص",
      focused: "مركّز", confident: "واثق", neutral: "محايد",
      distracted: "مشتّت", anxious: "قلق",
      good: "جيد", average: "متوسط", poor: "سيئ",
      yes: "نعم", no: "لا",
      tagError: "تعذّرت إضافة الوسم.", journalError: "تعذّر حفظ المذكرة.",
    },
  },
  zh: {
    risk: {
      drawdownDesc: "扣除手续费后，您的利润从最高点回落了多少（美元）。由于不知道您的账户余额，因此不以百分比显示。",
      belowPeak: "低于最高点",
    },
    appName: "交易板",
    nav: {
      payments: "资金进出", feedback: "反馈",
      review: "复盘",
      tabHome: "首页", tabCalendar: "日历", tabTrades: "交易", tabBehavior: "行为", tabMenu: "菜单",
      dashboard: "仪表盘", calendar: "日历", heatmaps: "热力图",
      strategies: "策略", myStrategy: "我的策略", assets: "资产", myData: "我的数据",
      trades: "交易", behavior: "行为分析", risk: "风险",
      pnl: "盈亏", statements: "财务报表", cashFlow: "现金流", trends: "趋势", reports: "报告",
      news: "新闻", fundamentals: "市场基本面", research: "研究依据", library: "研究资料库", about: "关于", admin: "管理",
      import: "导入", sourceHealth: "数据源", settings: "设置",
      positions: "未平仓交易", backtest: "规则测试", plans: "方案",
      collapse: "收起侧边栏", expand: "展开侧边栏",
      results: "业绩", improve: "提升", money: "资金", market: "市场", more: "更多", signOut: "退出登录"
    },
    lang: { en: "English", es: "Español", ar: "العربية", zh: "中文", ru: "Русский", ko: "한국어" },
    dashboard: {
      tabs: {
        overview: "概览",
        chart: "图表",
      },
      netPnl: "净盈亏", winRate: "胜率",
      disciplineSignal: "纪律信号", daysTraded: "交易天数",
      yearView: "年", monthView: "月",
      topMistakes: "主要错误", bestPatterns: "最佳模式",
      onPlan: "按计划", slipping: "滑落", offPlan: "脱离计划",
      noTrades: "本月暂无交易。",
    },
    behavior: {
      subtitle: "您的心理优势 — 识别、量化并可操作。",
      periods: { "7d": "7天", "30d": "30天", "3m": "3月", "1y": "1年", all: "全部" },
      report: "行为报告", patterns: "检测到的模式",
      tagAttribution: "标签归因", signals: "交易结果",
      hourly: "24小时活动", holdTime: "平均持仓时间",
      winners: "盈利", losers: "亏损", hours: "时",
      tradesLabel: "笔", avgPnl: "均盈亏", winRateLabel: "胜率",
      revenge: "报复交易率", overtrading: "过度交易",
      profitFactor: "盈利因子", expectancy: "期望值",
      noData: "此期间无交易数据。",
      hourlyNote: "按小时(您的时区)的均盈亏与交易量",
      holdNote: "每笔交易结果的平均持仓时长",
      winHold: "盈利持仓", lossHold: "亏损持仓",
      edgeAmplifier: "优势放大", costlyHabit: "代价习惯", neutral: "中性",
    },
    common: {
      loading: "加载中…", noData: "无数据",
      darkMode: "深色模式", lightMode: "浅色模式",
    },
    trades: {
      subtitle: "查看和筛选完整交易记录。",
      asset: "资产", searchAsset: "搜索币种",
      exchange: "交易所", allExchanges: "全部交易所",
      date: "日期", symbol: "币对", direction: "方向",
      size: "数量", entryExit: "开仓 / 平仓", leverage: "杠杆", pnl: "盈亏", fees: "手续费",
      noResults: "未找到符合条件的交易。",
      previous: "上一页", next: "下一页",
    },
    timeRange: {
      "7d": "7天", "30d": "30天", "3m": "3月", "6m": "6月", "1y": "1年",
      ytd: "今年至今", all: "全部", custom: "自定义范围",
    },
    settings: {
      title: "设置", subtitle: "管理应用偏好和提醒阈值。",
      general: "基本偏好", generalDesc: "更新显示和本地化设置。",
      theme: "主题", themeLight: "浅色", themeDark: "深色", themeHigh: "高对比度",
      language: "语言", currency: "显示货币",
      pnlAlert: "未实现盈亏提醒阈值（可选）",
      pnlAlertDesc: "当持仓达到该负数时通知您。",
      privacyMode: "隐私模式", privacyDesc: "在整个应用中隐藏敏感余额和盈亏数据。",
      saving: "保存中...", save: "保存设置",
      saved: "设置已保存", savedDesc: "您的偏好已更新。",
      error: "错误", errorDesc: "保存设置失败。",
    },
    sourceHealth: {
      title: "系统状态", subtitle: "监控与交易所和数据源的连接状态。",
      systemIs: "系统", lastChecked: "最后检查：",
      status: "状态", latency: "延迟", delay: "滞后", realtime: "实时", primary: "主要",
    },
    dayview: {
      summary: "当日总结", netPnl: "扣费后净盈亏", feesPaid: "手续费", journal: "每日日记",
      tradeEvidence: "交易记录", tagHint: "为每笔交易打标签，按标签比较结果",
      mistakesDetected: "您标记的错误",
      disclaimer: "仅供教育目的——非投资建议。",
      noTrades: "当天无交易记录。",
      noTradesAdd: "当天无交易记录。",
      onlyOpen: "当天只有未平仓交易。平仓后结果会显示在这里。",
      moodLabel: "入场前的心态如何？", sleepLabel: "睡眠质量",
      planLabel: "是否遵循交易计划", marketLabel: "市场背景", notesLabel: "笔记",
      notesPlaceholder: "今天发生了什么？有什么可以改进的？哪些做得好？",
      marketPlaceholder: "例如：FOMC日，开盘震荡，强趋势...",
      saveJournal: "保存日记", saving: "保存中…", journalSaved: "日记已保存",
      entry: "开仓:", exit: "平仓:",
      done: "完成", addTag: "+ 标签", customTag: "自定义标签",
      focused: "专注", confident: "自信", neutral: "平静",
      distracted: "分心", anxious: "焦虑",
      good: "良好", average: "一般", poor: "较差",
      yes: "是", no: "否",
      tagError: "添加标签失败。", journalError: "保存日记失败。",
    },
  },
  ru: {
    risk: {
      drawdownDesc: "Насколько прибыль после комиссий опускалась ниже своего максимума, в долларах. Процент не показан: баланс счёта неизвестен.",
      belowPeak: "Ниже максимума",
    },
    appName: "ТрейдерБорд",
    nav: {
      payments: "Приход и расход", feedback: "Отзывы",
      review: "Обзор",
      tabHome: "Главная", tabCalendar: "Календарь", tabTrades: "Сделки", tabBehavior: "Поведение", tabMenu: "Меню",
      dashboard: "Дашборд", calendar: "Календарь", heatmaps: "Тепловые карты",
      strategies: "Стратегии", myStrategy: "Моя стратегия", assets: "Активы", myData: "Мои данные",
      trades: "Сделки", behavior: "Поведение", risk: "Риск",
      pnl: "Прибыль и убытки", statements: "Отчётность", cashFlow: "Движение денег", trends: "Тренды", reports: "Отчёты",
      news: "Новости", fundamentals: "Фундаментал рынка", research: "Исследования", library: "Библиотека исследований", about: "О сервисе", admin: "Админ",
      import: "Импорт", sourceHealth: "Источник данных", settings: "Настройки",
      positions: "Открытые сделки", backtest: "Тест правил", plans: "Тарифы",
      collapse: "Свернуть панель", expand: "Развернуть панель",
      results: "Результаты", improve: "Развитие", money: "Деньги", market: "Рынок", more: "Ещё", signOut: "Выйти"
    },
    lang: { en: "English", es: "Español", ar: "العربية", zh: "中文", ru: "Русский", ko: "한국어" },
    dashboard: {
      tabs: {
        overview: "Обзор",
        chart: "График",
      },
      netPnl: "Чистый P&L", winRate: "Винрейт",
      disciplineSignal: "Дисциплина", daysTraded: "торг. дней",
      yearView: "Год", monthView: "Месяц",
      topMistakes: "Главные ошибки", bestPatterns: "Лучшие паттерны",
      onPlan: "По плану", slipping: "Ухудшение", offPlan: "Вне плана",
      noTrades: "Сделок в этом месяце нет.",
    },
    behavior: {
      subtitle: "Ваше психологическое преимущество — выявлено, измерено, применимо.",
      periods: { "7d": "7Д", "30d": "30Д", "3m": "3М", "1y": "1Г", all: "Всё время" },
      report: "Отчёт о поведении", patterns: "Обнаруженные паттерны",
      tagAttribution: "Атрибуция тегов", signals: "Результаты торговли",
      hourly: "Активность за 24 часа", holdTime: "Среднее время удержания",
      winners: "Прибыльные", losers: "Убыточные", hours: "ч",
      tradesLabel: "сделок", avgPnl: "средний P&L", winRateLabel: "винрейт",
      revenge: "Реванш-трейды", overtrading: "Перебор сделок",
      profitFactor: "Профит-фактор", expectancy: "Матожидание",
      noData: "Нет данных о сделках за этот период.",
      hourlyNote: "Средний P&L и количество сделок по часам (ваше время)",
      holdNote: "Среднее время удержания по результату сделки",
      winHold: "Прибыльные удерж.", lossHold: "Убыточные удерж.",
      edgeAmplifier: "Усилитель преимущества", costlyHabit: "Дорогая привычка", neutral: "Нейтрально",
    },
    common: {
      loading: "Загрузка…", noData: "Нет данных",
      darkMode: "Тёмная тема", lightMode: "Светлая тема",
    },
    trades: {
      subtitle: "Просматривайте и фильтруйте полную историю торговли.",
      asset: "Актив", searchAsset: "Поиск монеты",
      exchange: "Биржа", allExchanges: "Все биржи",
      date: "Дата", symbol: "Символ", direction: "Направление",
      size: "Объём", entryExit: "Вход / Выход", leverage: "Плечо", pnl: "P&L", fees: "Комиссии",
      noResults: "Сделок по заданным фильтрам не найдено.",
      previous: "Назад", next: "Далее",
    },
    timeRange: {
      "7d": "7Д", "30d": "30Д", "3m": "3М", "6m": "6М", "1y": "1Г",
      ytd: "С начала года", all: "Всё", custom: "Свой диапазон",
    },
    settings: {
      title: "Настройки", subtitle: "Управляйте предпочтениями приложения и порогами уведомлений.",
      general: "Основные настройки", generalDesc: "Обновите настройки отображения и локализации.",
      theme: "Тема", themeLight: "Светлая", themeDark: "Тёмная", themeHigh: "Высокий контраст",
      language: "Язык", currency: "Валюта отображения",
      pnlAlert: "Порог уведомления по нереализованному P&L (необязательно)",
      pnlAlertDesc: "Получать уведомление, когда позиция достигает этого отрицательного значения.",
      privacyMode: "Режим конфиденциальности", privacyDesc: "Скрыть чувствительные балансы и P&L.",
      saving: "Сохранение...", save: "Сохранить настройки",
      saved: "Настройки сохранены", savedDesc: "Ваши предпочтения обновлены.",
      error: "Ошибка", errorDesc: "Не удалось сохранить настройки.",
    },
    sourceHealth: {
      title: "Состояние системы", subtitle: "Мониторинг подключения к биржам и источникам данных.",
      systemIs: "Система", lastChecked: "Последняя проверка:",
      status: "Статус", latency: "Задержка", delay: "Запаздывание", realtime: "В реальном времени", primary: "Основной",
    },
    dayview: {
      summary: "Итоги дня", netPnl: "Чистый P&L после комиссий", feesPaid: "Комиссии", journal: "Ежедневный дневник",
      tradeEvidence: "Доказательства сделок", tagHint: "Добавьте тег к каждой сделке, чтобы сравнить результаты по тегам",
      mistakesDetected: "Отмеченные вами ошибки",
      disclaimer: "Только в образовательных целях — не финансовый совет.",
      noTrades: "В этот день сделок не зафиксировано.",
      noTradesAdd: "В этот день сделок нет.",
      onlyOpen: "В этот день есть только открытые сделки. Результат появится после закрытия.",
      moodLabel: "Как вы себя чувствовали перед торговлей?", sleepLabel: "Качество сна",
      planLabel: "Следование торговому плану", marketLabel: "Контекст рынка", notesLabel: "Заметки",
      notesPlaceholder: "Что произошло сегодня? Что бы вы сделали иначе? Что прошло хорошо?",
      marketPlaceholder: "Напр.: день FOMC, боковой открытие, сильный тренд...",
      saveJournal: "Сохранить дневник", saving: "Сохранение…", journalSaved: "Дневник сохранён",
      entry: "Вход:", exit: "Выход:",
      done: "Готово", addTag: "+ Тег", customTag: "свой тег",
      focused: "Сосредоточен", confident: "Уверен", neutral: "Нейтрально",
      distracted: "Рассеян", anxious: "Тревожен",
      good: "Хорошо", average: "Средне", poor: "Плохо",
      yes: "Да", no: "Нет",
      tagError: "Не удалось добавить тег.", journalError: "Не удалось сохранить дневник.",
    },
  },
  es: {
    risk: {
      drawdownDesc: "Cuánto cayó tu beneficio desde su mejor punto, en dólares tras comisiones. No es un porcentaje porque no conocemos el saldo de tu cuenta.",
      belowPeak: "Por debajo del máximo",
    },
    appName: "TraderBoard",
    nav: {
      payments: "Dinero que entra y sale", feedback: "Comentarios",
      review: "Revisión",
      tabHome: "Inicio", tabCalendar: "Calendario", tabTrades: "Operaciones", tabBehavior: "Conducta", tabMenu: "Menú",
      dashboard: "Panel", calendar: "Calendario", heatmaps: "Mapas de calor",
      strategies: "Estrategias", myStrategy: "Mi estrategia", assets: "Activos", myData: "Mis datos",
      trades: "Operaciones", behavior: "Comportamiento", risk: "Riesgo",
      pnl: "Ganancias y pérdidas", statements: "Estados financieros", cashFlow: "Flujo de caja", trends: "Tendencias", reports: "Informes",
      news: "Noticias", fundamentals: "Fundamentos", research: "Investigación", library: "Biblioteca de investigación", about: "Acerca de", admin: "Administración",
      import: "Importar", sourceHealth: "Estado de fuente", settings: "Ajustes",
      positions: "Operaciones abiertas", backtest: "Prueba de reglas", plans: "Planes",
      collapse: "Contraer barra", expand: "Expandir barra",
      results: "Resultados", improve: "Mejorar", money: "Dinero", market: "Mercado", more: "Más", signOut: "Cerrar sesión"
    },
    lang: { en: "English", es: "Español", ar: "العربية", zh: "中文", ru: "Русский", ko: "한국어" },
    dashboard: {
      tabs: {
        overview: "Resumen",
        chart: "Gráfico",
      },
      netPnl: "PnL Neto", winRate: "Tasa de acierto",
      disciplineSignal: "Señal de disciplina", daysTraded: "días operados",
      yearView: "Año", monthView: "Mes",
      topMistakes: "Principales errores", bestPatterns: "Mejores patrones",
      onPlan: "Según plan", slipping: "Bajando", offPlan: "Fuera de plan",
      noTrades: "Sin operaciones este mes.",
    },
    behavior: {
      subtitle: "Tu ventaja psicológica: identificada, medida y accionable.",
      periods: { "7d": "7D", "30d": "30D", "3m": "3M", "1y": "1A", all: "Todo" },
      report: "Informe de conducta", patterns: "Patrones detectados",
      tagAttribution: "Atribución de etiquetas", signals: "Resultados de trading",
      hourly: "Actividad 24h", holdTime: "Tiempo de retención promedio",
      winners: "Ganadores", losers: "Perdedores", hours: "h",
      tradesLabel: "operaciones", avgPnl: "PnL prom", winRateLabel: "tasa acierto",
      revenge: "Tasa de venganza", overtrading: "Sobreoperación",
      profitFactor: "Factor de beneficio", expectancy: "Expectativa",
      noData: "Sin datos para este periodo.",
      hourlyNote: "PnL promedio y conteo por hora (tu hora)",
      holdNote: "Duración promedio por resultado",
      winHold: "Retención ganadores", lossHold: "Retención perdedores",
      edgeAmplifier: "Amplificador de ventaja", costlyHabit: "Hábito costoso", neutral: "Neutral",
    },
    common: {
      loading: "Cargando...", noData: "Sin datos",
      darkMode: "Modo Oscuro", lightMode: "Modo Claro",
    },
    trades: {
      subtitle: "Consulta y filtra el historial completo de tu trading.",
      asset: "Activo", searchAsset: "Buscar moneda",
      exchange: "Exchange", allExchanges: "Todos los Exchanges",
      date: "Fecha", symbol: "Símbolo", direction: "Dirección",
      size: "Tamaño", entryExit: "Entrada / Salida", leverage: "Apalancamiento", pnl: "PnL", fees: "Comisiones",
      noResults: "No se encontraron operaciones con esos filtros.",
      previous: "Anterior", next: "Siguiente",
    },
    timeRange: {
      "7d": "7D", "30d": "30D", "3m": "3M", "6m": "6M", "1y": "1A",
      ytd: "Año actual", all: "Todo", custom: "Rango personalizado",
    },
    settings: {
      title: "Ajustes", subtitle: "Gestiona las preferencias y umbrales de alerta de la aplicación.",
      general: "Preferencias Generales", generalDesc: "Actualiza tus ajustes de visualización y localización.",
      theme: "Tema", themeLight: "Claro", themeDark: "Oscuro", themeHigh: "Alto Contraste",
      language: "Idioma", currency: "Moneda de Visualización",
      pnlAlert: "Umbral de Alerta de PnL No Realizado (Opcional)",
      pnlAlertDesc: "Recibe una notificación cuando una posición alcance este valor negativo.",
      privacyMode: "Modo Privacidad", privacyDesc: "Oculta los saldos y PnL sensibles en toda la app.",
      saving: "Guardando...", save: "Guardar Ajustes",
      saved: "Ajustes Guardados", savedDesc: "Tus preferencias han sido actualizadas.",
      error: "Error", errorDesc: "No se pudieron guardar los ajustes.",
    },
    sourceHealth: {
      title: "Estado del Sistema", subtitle: "Monitoriza el estado de conexión a exchanges y fuentes de datos.",
      systemIs: "El sistema está", lastChecked: "Última comprobación:",
      status: "Estado", latency: "Latencia", delay: "Retraso", realtime: "Tiempo real", primary: "Principal",
    },
    dayview: {
      summary: "Resumen del día", netPnl: "P&L neto tras comisiones", feesPaid: "Comisiones", journal: "Diario Diario",
      tradeEvidence: "Evidencia de Operaciones", tagHint: "Etiqueta cada operación para comparar resultados por etiqueta",
      mistakesDetected: "Errores que etiquetaste",
      disclaimer: "Solo con fines educativos — no es asesoramiento financiero.",
      noTrades: "No hay operaciones registradas en este día.",
      noTradesAdd: "No hay operaciones registradas este día.",
      onlyOpen: "Este día solo tiene operaciones abiertas. El resultado aparecerá al cerrarlas.",
      moodLabel: "¿Cómo te sentías al entrar?", sleepLabel: "Calidad del sueño",
      planLabel: "Seguiste el plan de trading", marketLabel: "Contexto de mercado", notesLabel: "Notas",
      notesPlaceholder: "¿Qué pasó hoy? ¿Qué harías diferente? ¿Qué salió bien?",
      marketPlaceholder: "Ej.: día FOMC, apertura lateral, tendencia fuerte...",
      saveJournal: "Guardar Diario", saving: "Guardando…", journalSaved: "Diario guardado",
      entry: "Entrada:", exit: "Salida:",
      done: "Listo", addTag: "+ Etiq.", customTag: "etiqueta propia",
      focused: "Enfocado", confident: "Seguro", neutral: "Neutral",
      distracted: "Distraído", anxious: "Ansioso",
      good: "Bueno", average: "Regular", poor: "Malo",
      yes: "Sí", no: "No",
      tagError: "Error al añadir etiqueta.", journalError: "Error al guardar el diario.",
    },
  },
} as const;

// Fill translations that are missing from the table above (lib/i18n-extra.ts).
for (const [lang, extra] of Object.entries(EXTRA)) fillMissing((T as any)[lang], extra);

Object.assign(T, { ko, tr });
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

/** The saved choice; on a first visit, the browser's own language when the site speaks it. */
export function firstLang(): Lang {
  const wanted = [localStorage.getItem("tb_lang"), ...navigator.languages].map(l => l?.slice(0, 2));
  return LANGS.find(l => l === wanted.find(w => LANGS.includes(w as Lang))) ?? "en";
}

/** The first language is loaded in main.tsx, before the page is drawn. */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(firstLang);
  setSayLang(lang);

  const setLang = (l: Lang) => {
    localStorage.setItem("tb_lang", l);
    // The page changes once the texts are here. Two quick choices: the last one counts. No connection: the page stays as it is.
    loadLang(l).then(() => { if (firstLang() === l) setLangState(l); }, () => {});
  };

  const dir: "ltr" | "rtl" = lang === "ar" ? "rtl" : "ltr";

  useEffect(() => {
    document.documentElement.dir = dir;
    document.documentElement.lang = lang;
  }, [lang, dir]);

  const t = (key: string): string => {
    const text = worded(getNestedValue((T as Record<string, unknown>)[lang], key) || getNestedValue(T["en"], key) || key);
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
