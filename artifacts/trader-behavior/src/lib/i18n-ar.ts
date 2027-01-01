/** Arabic for the shared texts in i18n.tsx (t("...")). A text missing here falls back to English. */
const ar = {
  risk: {
    drawdownDesc: "كم انخفض ربحك عن أعلى نقطة وصل إليها، بالدولار وبعد الرسوم. لا نعرضه بالنسبة المئوية لأن رصيد حسابك غير معروف لنا.",
    belowPeak: "أقل من أعلى نقطة", title: "تحليل المخاطر", subtitle: "كم يمكن أن تخسر، وما مدى تركّز صفقاتك.", maxDrawdown: "أكبر تراجع",
    sharpe: "نسبة شارب", sortino: "نسبة سورتينو", var95: "القيمة المعرّضة للخطر (95%)", cvar95: "القيمة المعرّضة للخطر المشروطة",
    dailySharpe: "شارب اليومية", stdDev: "الانحراف المعياري", avgReturn: "متوسط العائد", maxConsecLosses: "أطول سلسلة خسائر",
    concentration: "تركّز الصفقات", concentrationRisk: "مخاطر التركّز", correlation: "الارتباط بين العملات",
    correlationDesc: "ارتباط النتيجة اليومية بين كل عملتين. الارتباط الموجب العالي يزيد المخاطر.", drawdownCurve: "منحنى التراجع",
    topAssetExposure: "العملات الأكثر تداولًا", noData: "لا توجد صفقات كافية لتحليل المخاطر.",
    periods: {
      "7d": "7 أيام", "30d": "30 يومًا", "3m": "3 أشهر", "1y": "سنة", all: "الكل",
    },
  },
  appName: "ترايدر بورد",
  nav: {
    review: "المراجعة", tabHome: "الرئيسية", tabCalendar: "التقويم", tabTrades: "الصفقات", tabBehavior: "السلوك", tabMenu: "القائمة",
    dashboard: "لوحة التحكم", calendar: "التقويم", heatmaps: "خرائط حرارية", strategies: "الاستراتيجيات", myStrategy: "استراتيجيتي", assets: "الأصول",
    myData: "بياناتي", trades: "الصفقات", behavior: "السلوك", risk: "المخاطر", pnl: "الأرباح والخسائر", statements: "القوائم المالية",
    cashFlow: "التدفق النقدي", payments: "الأموال الداخلة والخارجة", feedback: "رأيك", trends: "الاتجاهات", reports: "التقارير", news: "الأخبار",
    fundamentals: "أساسيات السوق", research: "الأبحاث", library: "مكتبة الأبحاث", about: "عن TraderBoard", admin: "الإدارة", import: "استيراد",
    sourceHealth: "سلامة البيانات", settings: "الإعدادات", positions: "الصفقات المفتوحة", backtest: "اختبار القواعد", plans: "الباقات",
    collapse: "طي الشريط", expand: "توسيع الشريط", results: "النتائج", improve: "تحسين الأداء", money: "الأموال", market: "السوق", more: "المزيد",
    signOut: "تسجيل الخروج",
  },
  lang: {
    en: "English", es: "Español", ar: "العربية", zh: "中文", ru: "Русский", ko: "한국어",
  },
  dashboard: {
    tabs: {
      overview: "نظرة عامة", chart: "رسم بياني",
    },
    netPnl: "صافي الربح", winRate: "نسبة النجاح", disciplineSignal: "إشارة الانضباط", daysTraded: "أيام تداول", yearView: "سنة", monthView: "شهر",
    topMistakes: "أبرز الأخطاء", bestPatterns: "أفضل الأنماط", onPlan: "وفق الخطة", slipping: "انزلاق", offPlan: "خارج الخطة",
    noTrades: "لا توجد صفقات هذا الشهر.",
  },
  evidence: {
    title: "وش تقول صفقاتك",
    scoreNote: "100 تعني أنه لم يظهر أي من الانحيازين. يُحسب أمران بالتساوي: ترك الصفقات الخاسرة، والمخاطرة بعد الخسارة. الربح ونسبة النجاح لا يؤثران في الدرجة.",
    noScore: "لا توجد بيانات كافية لحساب الدرجة", likelyRange: "المدى المرجّح", points: "النقاط", notScored: "للاطلاع فقط، ولا تدخل في الدرجة.",
    evenIs50: "50% تعني عدم وجود فرق.", needTrades: "نحتاج إلى صفقات مغلقة أكثر، على 10 أيام على الأقل.",
    needDays: "نحتاج إلى أيام أكثر فيها صفقات مبكرة ومتأخرة.", afterLoss: "خسائر:", afterWin: "أرباح:",
    noStudy: "لم نجد دراسة تختبر هذا السلوك مباشرةً.",
    missingClose: "صفقة مغلقة بدون وقت إغلاق، لذلك لا يمكن قياس مدة الاحتفاظ أو السلوك بعد الخسارة فيها. أضف عمود close_time إلى ملف CSV.",
    status: {
      detected: "يوجد انحياز", opposite: "النمط المعاكس", minimal: "لا يوجد انحياز قوي", inconclusive: "غير واضح بعد",
      insufficient_data: "يحتاج إلى بيانات",
    },
    loss_holding: {
      name: "التمسك بالصفقات الخاسرة مدة أطول", meaning: "من المرات كانت الصفقة الخاسرة مفتوحة مدة أطول من الرابحة.",
      study: "في دراسة على حسابات وساطة أمريكية، وفي أيام البيع، أغلق الحساب المتوسط 57% من صفقاته الرابحة و36% فقط من الخاسرة. قد ينتج هذا النمط أيضًا عن وقف خسارة بعيد، فراجع خطتك أولًا.",
      opposite: "يغلق الخاسرة أسرع",
    },
    size_later_in_day: {
      name: "صفقات أكبر لاحقًا في اليوم بعد خسارة مبكرة", meaning: "من المرات كانت الصفقات اللاحقة أكبر في الأيام التي بدأت بخسارة.",
      study: "زاد متداولو العقود الآجلة في شيكاغو مخاطرتهم بعد الظهر عقب خسائر الصباح، بينما زادها متداولو الخيارات في تايوان عقب الأرباح. الناس مختلفون، لذلك نقارنك بنفسك.",
      opposite: "أكبر بعد الأرباح المبكرة",
    },
    size_after_loss: {
      name: "صفقة أكبر بعد الخسارة مباشرةً", meaning: "من المرات كانت الصفقة التالية لخسارة أكبر من التالية لربح.",
      study: "في التجارب المعملية قلّل الناس عادةً المخاطرة بعد خسارة محققة، وكذلك فعل المراهنون في سباقات الخيل. لذلك فإن زيادة الحجم بعد الخسارة سلوك غير معتاد.",
      opposite: "أكبر بعد الأرباح",
    },
    reentry_speed: {
      name: "الرجوع للسوق أسرع بعد الخسارة", meaning: "من المرات رجعت بعد الخسارة أسرع مما ترجع بعد الربح.",
      study: "يُسمّى غالبًا التداول الانتقامي. نعرضه لتحكم عليه بنفسك.", detected: "أسرع بعد الخسائر", opposite: "أبطأ بعد الخسائر",
    },
    tips: {
      letting_go: "ما نجح في تجربة مضبوطة: تحديد أمر وقف خسارة تلقائي عند فتح الصفقة. التذكير وحده لم يفد.",
      risk_after_loss: "حدّد حجم الصفقة وسقف الرافعة قبل بدء الجلسة. عندما حُدّدت الرافعة تنظيميًا لمتداولي العملات في أمريكا، انخفضت خسائر أصحاب الرافعة العالية بنسبة 40%.",
    },
    profiles: {
      holds_losers: {
        name: "يتمسك بالخاسرة", text: "تُبقي الصفقات الخاسرة مفتوحة مدة أطول من الرابحة، بفارق أكبر مما تفسره المصادفة.",
      },
      raises_risk_after_losses: {
        name: "يزيد المخاطرة بعد الخسارة", text: "يكبر حجم صفقاتك بعد الخسائر، بفارق أكبر مما تفسره المصادفة.",
      },
      both: {
        name: "يتمسك بالخاسرة ويزيد المخاطرة", text: "تُبقي الصفقات الخاسرة مدة أطول، ويكبر حجم صفقاتك بعد الخسائر.",
      },
      more_risk_after_wins: {
        name: "يزيد المخاطرة بعد الأرباح", text: "صفقاتك بعد الأرباح أكبر منها بعد الخسائر. تسميه الدراسات «أثر اللعب بمال الربح».",
      },
      no_strong_bias: {
        name: "لا يوجد انحياز قوي", text: "بياناتك كافية لاستبعاد انحياز كبير في الجوانب المقاسة.",
      },
      not_enough_evidence: {
        name: "لا يوجد نمط واضح بعد", text: "قد تكون نتائجك حتى الآن مصادفة. المزيد من الصفقات أو فترة أطول سيوضح الصورة.",
      },
      not_enough_data: {
        name: "لا توجد بيانات كافية بعد", text: "اختر فترة أطول، أو استورد المزيد من الصفقات المغلقة مع وقتي الفتح والإغلاق.",
      },
    },
    result: {
      name: "هل نتيجتك مهارة أو حظ؟", profit_beyond_luck: "ربحك أكبر مما يفسره الحظ عادةً.", loss_beyond_luck: "خسائرك أكبر مما يفسره سوء الحظ عادةً.",
      not_distinguishable_from_luck: "لا يمكن حتى الآن تمييز نتيجتك عن الحظ.", insufficient_data: "نحتاج إلى 20 صفقة مغلقة على الأقل على مدى 10 أيام.",
      perTrade: "المتوسط لكل صفقة بعد الرسوم", fees: "ربحت قبل الرسوم، لكن الرسوم حوّلت الربح إلى خسارة.",
      study: "في تايوان، استطاع أقل من 1% من المتداولين اليوميين تحقيق عوائد غير اعتيادية بانتظام بعد الرسوم. وفي أمريكا حققت الأسر الأكثر تداولًا 11.4% سنويًا مقابل 17.9% للسوق.",
    },
  },
  behavior: {
    subtitle: "عاداتك في التداول مقيسة بتاريخك أنت.",
    periods: {
      "7d": "7 أيام", "30d": "30 يومًا", "3m": "3 أشهر", "1y": "سنة", all: "منذ البداية",
    },
    report: "التقرير السلوكي", patterns: "الأنماط المكتشفة", tagAttribution: "النتيجة حسب الوسوم", signals: "نتائج التداول", hourly: "النشاط خلال اليوم",
    holdTime: "متوسط مدة الاحتفاظ", winners: "رابحة", losers: "خاسرة", hours: "ساعة", tradesLabel: "صفقات", avgPnl: "متوسط النتيجة",
    winRateLabel: "نسبة النجاح", revenge: "العودة سريعًا بعد الخسارة", overtrading: "الإفراط في التداول", profitFactor: "معامل الربح",
    expectancy: "متوسط الصفقة", noData: "لا توجد بيانات صفقات لهذه الفترة.", hourlyNote: "متوسط النتيجة وعدد الصفقات لكل ساعة (بتوقيتك)",
    holdNote: "متوسط مدة الاحتفاظ حسب نتيجة الصفقة", winHold: "مدة الصفقات الرابحة", lossHold: "مدة الصفقات الخاسرة", edgeAmplifier: "مُعزِّز الميزة",
    costlyHabit: "عادة مكلفة", neutral: "محايد", archetype: "ملف المتداول", archetypeSubtitle: "تصنيف حسب عدد صفقاتك واستخدامك للرافعة وأنواع الأسواق",
    traits: "السمات", streaks: "سلاسل الربح والخسارة", streaksSubtitle: "سلاسل الصفقات الرابحة والخاسرة، وما يحدث للنتيجة كلما طالت السلسلة",
    longestWin: "أطول سلسلة ربح", longestLoss: "أطول سلسلة خسارة", avgWinStreak: "متوسط سلسلة الربح", avgLossStreak: "متوسط سلسلة الخسارة",
    streakPosition: "الترتيب داخل السلسلة", afterWinStreak: "متوسط النتيجة بعد سلسلة ربح", afterLossStreak: "متوسط النتيجة بعد سلسلة خسارة",
    emotionalCorrelation: "المشاعر والنتيجة", emotionalSubtitle: "كيف يرتبط مزاجك ونومك والتزامك بالخطة بنتائج تداولك", emotion: "المزاج",
    sleep: "النوم", planAdherence: "الالتزام بالخطة", followed: "التزمت", deviated: "ما التزمت", journaledDays: "أيام فيها ملاحظات", coverage: "التغطية",
    noJournalData: "لا توجد ملاحظات بعد. سجّل مزاجك ونومك في صفحة اليوم لتشوف علاقتهما بنتائجك.", consistency: "وسم الصفقات",
    consistencySubtitle: "كم مرة تضع وسمًا على صفقاتك", tagRate: "نسبة الوسم", weeklyTagging: "الوسم أسبوعيًا", topTags: "أكثر الوسوم",
    heatmap: "خريطة الربحية", heatmapSubtitle: "متوسط النتيجة حسب يوم الأسبوع والساعة (بتوقيتك)", scoreTrend: "تطور درجة السلوك",
    scoreTrendSubtitle: "درجة السلوك أسبوعًا بأسبوع",
  },
  common: {
    loading: "جارٍ التحميل…", noData: "لا توجد بيانات", darkMode: "الوضع الداكن", lightMode: "الوضع الفاتح",
  },
  trades: {
    subtitle: "سجل تداولك الكامل، مع الفلاتر.", asset: "العملة", searchAsset: "ابحث عن عملة", exchange: "المنصة", allExchanges: "كل المنصات",
    date: "التاريخ", symbol: "الرمز", direction: "الاتجاه", size: "الحجم", entryExit: "الدخول / الخروج", leverage: "الرافعة", pnl: "النتيجة",
    fees: "الرسوم", noResults: "لا توجد صفقات تطابق الفلاتر.", previous: "السابق", next: "التالي", duration: "المدة", open: "مفتوحة", filters: "الفلاتر",
    showFilters: "إظهار الفلاتر", hideFilters: "إخفاء الفلاتر", clearFilters: "مسح الكل", allDirections: "كل الاتجاهات", long: "لونق", short: "شورت",
    allTypes: "كل الأنواع", spot: "فوري", futures: "عقود آجلة", options: "خيارات", leverageRange: "نطاق الرافعة", leverageMin: "الأدنى",
    leverageMax: "الأعلى", pnlRange: "نطاق النتيجة", pnlMin: "الأدنى ($)", pnlMax: "الأعلى ($)", dateRange: "الفترة", dateFrom: "من", dateTo: "إلى",
    tags: "الوسوم", tagsPlaceholder: "فلترة بالوسوم (افصل بينها بفاصلة)", narrativeTitle: "ملخص النشاط", narrativeLoading: "جارٍ إعداد الملخص…",
    pivotChart: "تحليل الصفقات", pivotBy: "التجميع حسب", pivotAsset: "العملة", pivotDirection: "الاتجاه", pivotDay: "اليوم", pivotLeverage: "الرافعة",
    pivotDuration: "المدة", activeFilters: "فلاتر مفعّلة", instrumentType: "النوع", statNetPnl: "النتيجة بعد الرسوم", statWinRate: "نسبة النجاح",
    statTrades: "الصفقات", chartPnl: "النتيجة", bucketLong: "لونق", bucketShort: "شورت", bucketOpen: "مفتوحة", bucketUnknown: "غير معروف",
    bucket1x: "1x", bucket2to5x: "2-5x", bucket6to20x: "6-20x", bucket20xPlus: "20x+", bucketUnder1h: "أقل من ساعة", bucket1to24h: "من ساعة إلى 24 ساعة",
    bucket1dPlus: "يوم أو أكثر", durationNote: "المدة تقريبية عندما لا يتوفر وقت الإغلاق.",
  },
  timeRange: {
    "7d": "7 أيام", "30d": "30 يومًا", "3m": "3 أشهر", "6m": "6 أشهر", "1y": "سنة", ytd: "منذ بداية العام", all: "الكل", custom: "نطاق مخصص",
  },
  settings: {
    title: "الإعدادات", subtitle: "إدارة تفضيلات التطبيق وحدود التنبيه.", general: "التفضيلات العامة", generalDesc: "تحديث إعدادات العرض والمنطقة.",
    theme: "المظهر", themeLight: "فاتح", themeDark: "داكن", themeHigh: "تباين عالٍ", language: "اللغة", currency: "عملة العرض",
    pnlAlert: "حد التنبيه للخسارة غير المحققة (اختياري)", pnlAlertDesc: "يصلك تنبيه عندما تبلغ خسارة صفقة هذا المبلغ.", privacyMode: "وضع الخصوصية",
    privacyDesc: "إخفاء الأرقام الحساسة في التطبيق.", saving: "جارٍ الحفظ…", save: "حفظ الإعدادات", saved: "حُفظت الإعدادات",
    savedDesc: "حُدّثت تفضيلاتك.", error: "خطأ", errorDesc: "تعذّر حفظ الإعدادات.",
  },
  sourceHealth: {
    title: "حالة الخدمة", subtitle: "مراقبة حالة الاتصال بالمنصات ومصادر البيانات.", systemIs: "النظام", lastChecked: "آخر فحص:", status: "الحالة",
    latency: "زمن الاستجابة", delay: "التأخير", realtime: "مباشر", primary: "أساسي",
  },
  dayview: {
    summary: "ملخص اليوم", netPnl: "صافي الربح بعد الرسوم", feesPaid: "الرسوم", journal: "المذكرة اليومية", tradeEvidence: "ملاحظات الصفقات",
    tagHint: "أضف وسمًا لكل صفقة لمقارنة النتائج حسب الوسم", mistakesDetected: "أخطاء وسمتها بنفسك", disclaimer: "للتعلّم فقط، وليس نصيحة مالية.",
    noTrades: "لا توجد صفقات في هذا اليوم.", noTradesAdd: "لا توجد صفقات مسجّلة في هذا اليوم.",
    onlyOpen: "صفقات هذا اليوم ما زالت مفتوحة. تظهر النتائج هنا بعد إغلاقها.", moodLabel: "كيف كانت نفسيتك عند الدخول؟", sleepLabel: "جودة النوم",
    planLabel: "الالتزام بخطة التداول", marketLabel: "حالة السوق", notesLabel: "ملاحظات", notesPlaceholder: "وش صار اليوم؟ وش كنت بتغيّر؟ ووش كان زين؟",
    marketPlaceholder: "مثال: يوم قرار الفائدة، افتتاح متذبذب، اتجاه قوي…", saveJournal: "حفظ المذكرة", saving: "جارٍ الحفظ…",
    journalSaved: "حُفظت المذكرة", entry: "دخول:", exit: "خروج:", done: "تم", addTag: "+ وسم", customTag: "وسم مخصص", focused: "مركّز",
    confident: "واثق", neutral: "محايد", distracted: "مشتّت", anxious: "قلق", good: "جيد", average: "متوسط", poor: "سيئ", yes: "نعم", no: "لا",
    tagError: "تعذّرت إضافة الوسم.", journalError: "تعذّر حفظ المذكرة.",
  },
  trends: {
    title: "الاتجاهات", subtitle: "تابع كيف تتغير نتائجك مع الوقت.", rollingPnl: "النتيجة المتراكمة", winRateTrend: "تطور نسبة النجاح",
    avgSizeTrend: "تطور متوسط حجم الصفقة", dowPerformance: "النتيجة حسب يوم الأسبوع", noData: "لا توجد صفقات كافية لتحليل الاتجاهات.",
    cumulative: "تراكمي", daily: "يومي",
  },
  reports: {
    title: "التقارير", subtitle: "ملخصات لأي فترة، للتصدير أو الحفظ أو الطباعة.", dateRange: "الفترة", from: "من", to: "إلى", generate: "إنشاء التقرير",
    exportCsv: "تصدير CSV", exportPdf: "حفظ PDF", print: "طباعة التقرير", summary: "الملخص", totalPnl: "إجمالي النتيجة", totalFees: "إجمالي الرسوم",
    winRate: "نسبة النجاح", avgWinner: "متوسط الصفقة الرابحة", avgLoser: "متوسط الصفقة الخاسرة", tradingDays: "أيام التداول", bestDay: "أفضل يوم",
    worstDay: "أصعب يوم", byAsset: "حسب العملة", dailyBreakdown: "النتيجة يومًا بيوم", noData: "اختر فترة لإنشاء التقرير.",
  },
  news: {
    title: "أخبار السوق", subtitle: "أحدث عناوين سوق العملات الرقمية.", noArticles: "لا توجد أخبار متاحة الآن.", tracking: "العملات التي تتداولها",
    readMore: "اقرأ المزيد", source: "المصدر", loading: "جارٍ تحميل الأخبار…",
  },
  calendar: {
    yearView: "سنة", monthView: "شهر", backToYear: "العودة إلى السنة", clickToZoom: "اضغط للتكبير", tradingDays: "أيام تداول", tradesShort: "صفقات",
    winShort: "ربح", netShort: "الصافي", fees: "الرسوم", noTrades: "لا توجد صفقات", legendNone: "لا شيء", legendProfit: "ربح", legendLoss: "خسارة",
    yearOverview: "نظرة على السنة", monthDetails: "تفاصيل الشهر", winRate: "نسبة النجاح", jumpToDay: "اضغط على أي يوم لفتح صفحته",
    noTradesYear: "لا توجد صفقات في هذه السنة بعد.",
  },
};
export default ar;
