/** Chinese for the shared texts in i18n.tsx (t("...")). A text missing here falls back to English. */
const zh = {
  risk: {
    drawdownDesc: "扣除手续费后，您的利润从最高点回落了多少（美元）。由于不知道您的账户余额，因此不以百分比显示。", belowPeak: "低于最高点", title: "风险分析", sharpe: "夏普比率", sortino: "索提诺比率",
    var95: "风险价值（95%）", cvar95: "条件风险价值", dailySharpe: "日夏普比率", stdDev: "标准差",
  },
  appName: "交易板",
  nav: {
    payments: "资金进出", feedback: "反馈", review: "复盘", tabHome: "首页", tabCalendar: "日历", tabTrades: "交易", tabBehavior: "行为", tabMenu: "菜单",
    dashboard: "仪表盘", calendar: "日历", heatmaps: "热力图", strategies: "策略", myStrategy: "我的策略", assets: "资产", myData: "我的数据", trades: "交易",
    behavior: "行为分析", risk: "风险", pnl: "盈亏", statements: "财务报表", cashFlow: "现金流", trends: "趋势", reports: "报告", news: "新闻", fundamentals: "市场基本面",
    research: "研究依据", library: "研究资料库", about: "关于", admin: "管理", import: "导入", sourceHealth: "数据源", settings: "设置", positions: "未平仓交易",
    backtest: "规则测试", plans: "方案", collapse: "收起侧边栏", expand: "展开侧边栏", results: "业绩", improve: "提升", money: "资金", market: "市场", more: "更多",
    signOut: "退出登录",
  },
  lang: {
    en: "English", es: "Español", ar: "العربية", zh: "中文", ru: "Русский", ko: "한국어",
  },
  dashboard: {
    tabs: {
      overview: "概览", chart: "图表",
    },
    netPnl: "净盈亏", winRate: "胜率", disciplineSignal: "纪律信号", daysTraded: "交易天数", yearView: "年", monthView: "月", topMistakes: "主要错误", bestPatterns: "最佳模式",
    onPlan: "按计划", slipping: "滑落", offPlan: "脱离计划", noTrades: "本月暂无交易。",
  },
  behavior: {
    subtitle: "您的心理优势 — 识别、量化并可操作。",
    periods: {
      "7d": "7天", "30d": "30天", "3m": "3月", "1y": "1年", all: "全部",
    },
    report: "行为报告", patterns: "检测到的模式", tagAttribution: "标签归因", signals: "交易结果", hourly: "24小时活动", holdTime: "平均持仓时间", winners: "盈利", losers: "亏损",
    hours: "时", tradesLabel: "笔", avgPnl: "均盈亏", winRateLabel: "胜率", revenge: "报复交易率", overtrading: "过度交易", profitFactor: "盈利因子", expectancy: "期望值",
    noData: "此期间无交易数据。", hourlyNote: "按小时(您的时区)的均盈亏与交易量", holdNote: "每笔交易结果的平均持仓时长", winHold: "盈利持仓", lossHold: "亏损持仓", edgeAmplifier: "优势放大",
    costlyHabit: "代价习惯", neutral: "中性", archetype: "交易者画像", archetypeSubtitle: "根据你的交易频率、杠杆使用和品种组合划分", traits: "特征", streaks: "连胜连亏分析",
    streaksSubtitle: "连胜与连亏的规律，以及连续第几笔时的损益", longestWin: "最长连胜", longestLoss: "最长连亏", avgWinStreak: "平均连胜", avgLossStreak: "平均连亏",
    streakPosition: "连续第几笔", afterWinStreak: "连胜 2 笔以上后的下一笔", afterLossStreak: "连亏 2 笔以上后的下一笔", emotionalCorrelation: "情绪与损益",
    emotionalSubtitle: "你记录的情绪、睡眠和计划执行情况与交易表现的关系", emotion: "情绪", sleep: "睡眠", planAdherence: "计划执行", followed: "遵守", deviated: "偏离",
    journaledDays: "已记录天数", coverage: "覆盖率", noJournalData: "还没有日志。在每日页面记录情绪和睡眠，即可看到它们与结果的关系。", consistency: "交易标签", consistencySubtitle: "你为交易添加标签的频率",
    tagRate: "标签率", weeklyTagging: "每周标签", topTags: "常用标签", heatmap: "盈利热力图", heatmapSubtitle: "按星期和小时统计的平均损益（你的时间）", scoreTrend: "行为评分走势",
    scoreTrendSubtitle: "每周行为评分",
  },
  common: {
    loading: "加载中…", noData: "无数据", darkMode: "深色模式", lightMode: "浅色模式",
  },
  trades: {
    subtitle: "查看和筛选完整交易记录。", asset: "资产", searchAsset: "搜索币种", exchange: "交易所", allExchanges: "全部交易所", date: "日期", symbol: "币对", direction: "方向",
    size: "数量", entryExit: "开仓 / 平仓", leverage: "杠杆", pnl: "盈亏", fees: "手续费", noResults: "未找到符合条件的交易。", previous: "上一页", next: "下一页", duration: "持仓时间",
    open: "未平仓", clearFilters: "全部清除", allDirections: "全部方向", long: "做多", short: "做空", allTypes: "全部类型", spot: "现货", futures: "合约", options: "期权",
    leverageRange: "杠杆范围", leverageMin: "最小", leverageMax: "最大", pnlRange: "损益范围", pnlMin: "最小（$）", pnlMax: "最大（$）", dateFrom: "从", dateTo: "到",
    tags: "标签", tagsPlaceholder: "按标签筛选（用逗号分隔）", narrativeTitle: "活动摘要", pivotChart: "交易分析", pivotAsset: "币种", pivotDirection: "方向", pivotDay: "星期",
    pivotLeverage: "杠杆", pivotDuration: "持仓时间", instrumentType: "类型", statNetPnl: "净损益", statWinRate: "胜率", statTrades: "交易", chartPnl: "损益",
    bucketLong: "做多", bucketShort: "做空", bucketOpen: "未平仓", bucketUnknown: "未知", bucket1x: "1x", bucket2to5x: "2-5x", bucket6to20x: "6-20x",
    bucket20xPlus: "20x+", bucketUnder1h: "<1 小时", bucket1to24h: "1-24 小时", bucket1dPlus: "1 天以上",
  },
  timeRange: {
    "7d": "7天", "30d": "30天", "3m": "3月", "6m": "6月", "1y": "1年", ytd: "今年至今", all: "全部", custom: "自定义范围",
  },
  settings: {
    title: "设置", subtitle: "管理应用偏好和提醒阈值。", general: "基本偏好", generalDesc: "更新显示和本地化设置。", theme: "主题", themeLight: "浅色", themeDark: "深色",
    themeHigh: "高对比度", language: "语言", currency: "显示货币", pnlAlert: "未实现盈亏提醒阈值（可选）", pnlAlertDesc: "当持仓达到该负数时通知您。", privacyMode: "隐私模式",
    privacyDesc: "在整个应用中隐藏敏感余额和盈亏数据。", saving: "保存中...", save: "保存设置", saved: "设置已保存", savedDesc: "您的偏好已更新。", error: "错误", errorDesc: "保存设置失败。",
  },
  sourceHealth: {
    title: "系统状态", subtitle: "监控与交易所和数据源的连接状态。", systemIs: "系统", lastChecked: "最后检查：", status: "状态", latency: "延迟", delay: "滞后", realtime: "实时",
    primary: "主要",
  },
  dayview: {
    summary: "当日总结", netPnl: "扣费后净盈亏", feesPaid: "手续费", journal: "每日日记", tradeEvidence: "交易记录", tagHint: "为每笔交易打标签，按标签比较结果", mistakesDetected: "您标记的错误",
    disclaimer: "仅供教育目的——非投资建议。", noTrades: "当天无交易记录。", noTradesAdd: "当天无交易记录。", onlyOpen: "当天只有未平仓交易。平仓后结果会显示在这里。", moodLabel: "入场前的心态如何？",
    sleepLabel: "睡眠质量", planLabel: "是否遵循交易计划", marketLabel: "市场背景", notesLabel: "笔记", notesPlaceholder: "今天发生了什么？有什么可以改进的？哪些做得好？",
    marketPlaceholder: "例如：利率决议日，开盘震荡，强趋势…", saveJournal: "保存日记", saving: "保存中…", journalSaved: "日记已保存", entry: "开仓:", exit: "平仓:", done: "完成",
    addTag: "+ 标签", customTag: "自定义标签", focused: "专注", confident: "自信", neutral: "平静", distracted: "分心", anxious: "焦虑", good: "良好", average: "一般",
    poor: "较差", yes: "是", no: "否", tagError: "添加标签失败。", journalError: "保存日记失败。",
  },
  trends: {
    title: "趋势",
  },
  reports: {
    title: "报告", subtitle: "生成并导出任意时间段的业绩摘要。", exportCsv: "导出 CSV", exportPdf: "存为 PDF", print: "打印报告", totalPnl: "总损益", totalFees: "总手续费",
    winRate: "胜率", avgWinner: "平均盈利", avgLoser: "平均亏损", tradingDays: "交易天数", bestDay: "最佳一天", worstDay: "最差一天", byAsset: "按币种", dailyBreakdown: "每日明细",
    noData: "这些日期内没有交易，请选择其他时间段。",
  },
  news: {
    title: "市场新闻", subtitle: "加密市场最新头条。", noArticles: "目前没有新闻。", tracking: "关注你的币种",
  },
  evidence: {
    title: "你的交易显示了什么", scoreNote: "100 表示两种偏差都没有迹象。两项同等计分：放下亏损单，以及亏损后的风险。盈利和胜率不影响分数。", noScore: "数据不足，无法计分", likelyRange: "可能范围", points: "分数",
    notScored: "仅供参考，不计分。", evenIs50: "50% 表示没有差别。", needTrades: "需要至少 10 天内更多已平仓交易。", needDays: "需要更多同时有早盘和晚些时候交易的日子。", afterLoss: "亏损：",
    afterWin: "盈利：", noStudy: "我们没有找到直接检验这一点的研究。", missingClose: "笔已平仓交易没有平仓时间，因此无法测量它们的持仓时间和亏损后行为。请在 CSV 中加入 close_time 列。",
    status: {
      detected: "发现偏差", opposite: "相反模式", minimal: "无明显偏差", inconclusive: "暂不明确", insufficient_data: "需要数据",
    },
    loss_holding: {
      name: "亏损单持有更久", meaning: "的情况下，亏损单持有时间比盈利单更长。", study: "一项美国券商账户研究发现，在卖出的日子里，平均账户兑现了 57% 的盈利，但只了结了 36% 的亏损。止损设得较宽也会造成这种情况，请先对照你的计划。",
      opposite: "更快止损",
    },
    size_later_in_day: {
      name: "早盘亏损后，当天晚些时候仓位更大", meaning: "的情况下，在以亏损开始的日子里，后面的交易更大。", study: "芝加哥期货交易员在上午亏损后下午承担更多风险；台湾期权交易员则在上午盈利后这样做。每个人不同，所以这里拿你和你自己比较。",
      opposite: "早盘盈利后更大",
    },
    size_after_loss: {
      name: "亏损后下一笔更大", meaning: "的情况下，亏损后的那笔交易比盈利后的那笔更大。", study: "在实验中，人们在已实现亏损后通常承担更少风险，赛马投注者也更保守。亏损后加大仓位并不常见。", opposite: "盈利后更大",
    },
    reentry_speed: {
      name: "亏损后更快再次入场", meaning: "的情况下，你在亏损后比盈利后更快再次入场。", study: "常被称为报复性交易。这里列出来，由你自己判断。", detected: "亏损后更快", opposite: "亏损后更慢",
    },
    tips: {
      letting_go: "对照实验中有效的方法：开仓时就设置自动止损。只靠提醒没有帮助。", risk_after_loss: "在交易前先定好仓位和杠杆上限。美国外汇交易员的杠杆被监管限制后，高杠杆交易员的亏损减少了 40%。",
    },
    profiles: {
      holds_losers: {
        name: "死扛亏损单", text: "你持有亏损单的时间比盈利单更长，超出了运气能解释的程度。",
      },
      raises_risk_after_losses: {
        name: "亏损后加大风险", text: "你在亏损后交易变大，超出了运气能解释的程度。",
      },
      both: {
        name: "死扛亏损单并加大风险", text: "你持有亏损单更久，而且亏损后交易变大。",
      },
      more_risk_after_wins: {
        name: "盈利后承担更多风险", text: "你在盈利后的交易比亏损后更大。研究称之为“赌场资金效应”。",
      },
      no_strong_bias: {
        name: "未发现明显偏差", text: "你的数据足以排除所测方面存在较大偏差。",
      },
      not_enough_evidence: {
        name: "暂无明确模式", text: "目前的结果可能只是运气。更多交易或更长时间会让结论更清楚。",
      },
      not_enough_data: {
        name: "数据尚不足", text: "请选择更长的时间段，或导入更多带开仓和平仓时间的已平仓交易。",
      },
    },
    result: {
      name: "你的结果是能力还是运气？", profit_beyond_luck: "你的盈利超出了运气通常能解释的程度。", loss_beyond_luck: "你的亏损超出了坏运气通常能解释的程度。",
      not_distinguishable_from_luck: "到目前为止，你的结果还无法与运气区分。", insufficient_data: "需要 10 天内至少 20 笔已平仓交易。", perTrade: "扣费后每笔平均", fees: "扣费前你是盈利的，但手续费让它变成了亏损。",
      study: "在台湾，不到 1% 的日内交易者能在扣费后稳定获得超额收益。在美国，交易最频繁的家庭年收益为 11.4%，而同期市场为 17.9%。",
    },
  },
};
export default zh;
