import { createContext, useContext, useState, useEffect, ReactNode } from "react";

export type Lang = "en" | "es" | "ar" | "zh" | "ru";

const T = {
  en: {
    appName: "TraderBoard",
    nav: {
      dashboard: "Dashboard", calendar: "Calendar", heatmaps: "Heatmaps", 
      trades: "Trades", behavior: "Behavior", risk: "Risk", 
      pnlBreakdown: "PnL Breakdown", trends: "Trends", reports: "Reports",
      news: "News", fundamentals: "Fundamentals",
      import: "Import", sourceHealth: "Source Health", settings: "Settings",
      collapse: "Collapse sidebar", expand: "Expand sidebar",
      sidebarMode: "Sidebar", bannerMode: "Top Bar",
      analytics: "Analytics", trading: "Trading", data: "Data", other: "Other"
    },
    lang: { en: "English", es: "Español", ar: "العربية", zh: "中文", ru: "Русский" },
    dashboard: {
      tabs: {
        overview: "Overview",
        pnlBreakdown: "PnL Breakdown",
        behavior: "Behavior",
        strategy: "Strategy & Assets",
        trends: "Trends",
        heatmaps: "Heatmaps"
      },
      netPnl: "Net PnL", winRate: "Win Rate", behaviorScore: "Behavior Score",
      disciplineSignal: "Discipline Signal", daysTraded: "days traded",
      yearView: "Year", monthView: "Month",
      behaviorToggle: "Behavior", pnlToggle: "P&L",
      topMistakes: "Top Mistakes", bestPatterns: "Best Patterns",
      onPlan: "On-plan", slipping: "Slipping", offPlan: "Off-plan",
      avgScore: "avg", noTrades: "No trades this month.",
    },
    behavior: {
      title: "Behavior Engine",
      subtitle: "Your psychological edge — identified, measured, and actionable.",
      periods: { "7d": "7D", "30d": "30D", "3m": "3M", "1y": "1Y", all: "All Time" },
      report: "Behavioral Report", patterns: "Detected Patterns",
      tagAttribution: "Tag Attribution", signals: "Discipline Signals",
      hourly: "24-Hour Activity", holdTime: "Average Hold Time",
      peak: "Peak Hour", danger: "Danger Zone",
      winners: "Winners", losers: "Losers", hours: "hrs",
      tradesLabel: "trades", avgPnl: "avg P&L", winRateLabel: "win rate",
      revenge: "Revenge Rate", overtrading: "Overtrading",
      profitFactor: "Profit Factor", expectancy: "Expectancy",
      noData: "No trade data for this period.",
      hourlyNote: "Average P&L and trade count per hour of day (UTC)",
      holdNote: "Average holding duration by trade outcome",
      winHold: "Winners held", lossHold: "Losers held",
      edgeAmplifier: "Edge amplifier", costlyHabit: "Costly habit", neutral: "Neutral",
    },
    common: {
      loading: "Loading…", noData: "No data",
      darkMode: "Dark Mode", lightMode: "Light Mode",
    },
  },
  ar: {
    appName: "ترايدر بورد",
    nav: {
      dashboard: "لوحة التحكم", calendar: "التقويم", heatmaps: "خرائط حرارية",
      trades: "الصفقات", behavior: "السلوك", risk: "المخاطر",
      pnlBreakdown: "تحليل ر/خ", trends: "الاتجاهات", reports: "التقارير",
      news: "الأخبار", fundamentals: "الأساسيات",
      import: "استيراد", sourceHealth: "صحة المصدر", settings: "الإعدادات",
      collapse: "طي الشريط", expand: "توسيع الشريط",
      sidebarMode: "شريط جانبي", bannerMode: "شريط علوي",
      analytics: "التحليلات", trading: "التداول", data: "البيانات", other: "أخرى"
    },
    lang: { en: "English", es: "Español", ar: "العربية", zh: "中文", ru: "Русский" },
    dashboard: {
      tabs: {
        overview: "نظرة عامة",
        pnlBreakdown: "تحليل ر/خ",
        behavior: "السلوك",
        strategy: "الاستراتيجية والأصول",
        trends: "الاتجاهات",
        heatmaps: "خرائط حرارية"
      },
      netPnl: "صافي ر/خ", winRate: "معدل الفوز", behaviorScore: "درجة السلوك",
      disciplineSignal: "إشارة الانضباط", daysTraded: "أيام تداول",
      yearView: "سنة", monthView: "شهر",
      behaviorToggle: "سلوك", pnlToggle: "ر/خ",
      topMistakes: "أبرز الأخطاء", bestPatterns: "أفضل الأنماط",
      onPlan: "وفق الخطة", slipping: "انزلاق", offPlan: "خارج الخطة",
      avgScore: "متوسط", noTrades: "لا توجد صفقات هذا الشهر.",
    },
    behavior: {
      title: "محرك السلوك",
      subtitle: "ميزتك النفسية — محددة، مقاسة، وقابلة للتنفيذ.",
      periods: { "7d": "٧أيام", "30d": "٣٠يوم", "3m": "٣أشهر", "1y": "سنة", all: "كل الوقت" },
      report: "التقرير السلوكي", patterns: "الأنماط المكتشفة",
      tagAttribution: "نسب الوسوم", signals: "إشارات الانضباط",
      hourly: "نشاط ٢٤ ساعة", holdTime: "متوسط مدة الاحتفاظ",
      peak: "ساعة الذروة", danger: "منطقة الخطر",
      winners: "رابحون", losers: "خاسرون", hours: "ساعة",
      tradesLabel: "صفقات", avgPnl: "متوسط ر/خ", winRateLabel: "معدل الفوز",
      revenge: "معدل الانتقام", overtrading: "الإفراط في التداول",
      profitFactor: "عامل الربح", expectancy: "التوقع الرياضي",
      noData: "لا توجد بيانات صفقات لهذه الفترة.",
      hourlyNote: "متوسط الربح/الخسارة وعدد الصفقات لكل ساعة (UTC)",
      holdNote: "متوسط مدة الاحتفاظ حسب نتيجة الصفقة",
      winHold: "احتفاظ الرابحين", lossHold: "احتفاظ الخاسرين",
      edgeAmplifier: "مُعزِّز الميزة", costlyHabit: "عادة مكلفة", neutral: "محايد",
    },
    common: {
      loading: "جارٍ التحميل…", noData: "لا توجد بيانات",
      darkMode: "الوضع الداكن", lightMode: "الوضع الفاتح",
    },
  },
  zh: {
    appName: "交易板",
    nav: {
      dashboard: "仪表盘", calendar: "日历", heatmaps: "热力图",
      trades: "交易", behavior: "行为分析", risk: "风险",
      pnlBreakdown: "盈亏分解", trends: "趋势", reports: "报告",
      news: "新闻", fundamentals: "基本面",
      import: "导入", sourceHealth: "数据源", settings: "设置",
      collapse: "收起侧边栏", expand: "展开侧边栏",
      sidebarMode: "侧边栏", bannerMode: "顶部栏",
      analytics: "分析", trading: "交易", data: "数据", other: "其他"
    },
    lang: { en: "English", es: "Español", ar: "العربية", zh: "中文", ru: "Русский" },
    dashboard: {
      tabs: {
        overview: "概览",
        pnlBreakdown: "盈亏分解",
        behavior: "行为分析",
        strategy: "策略与资产",
        trends: "趋势",
        heatmaps: "热力图"
      },
      netPnl: "净盈亏", winRate: "胜率", behaviorScore: "行为评分",
      disciplineSignal: "纪律信号", daysTraded: "交易天数",
      yearView: "年", monthView: "月",
      behaviorToggle: "行为", pnlToggle: "盈亏",
      topMistakes: "主要错误", bestPatterns: "最佳模式",
      onPlan: "按计划", slipping: "滑落", offPlan: "脱离计划",
      avgScore: "均分", noTrades: "本月暂无交易。",
    },
    behavior: {
      title: "行为引擎",
      subtitle: "您的心理优势 — 识别、量化并可操作。",
      periods: { "7d": "7天", "30d": "30天", "3m": "3月", "1y": "1年", all: "全部" },
      report: "行为报告", patterns: "检测到的模式",
      tagAttribution: "标签归因", signals: "纪律信号",
      hourly: "24小时活动", holdTime: "平均持仓时间",
      peak: "峰值时段", danger: "危险时段",
      winners: "盈利", losers: "亏损", hours: "时",
      tradesLabel: "笔", avgPnl: "均盈亏", winRateLabel: "胜率",
      revenge: "报复交易率", overtrading: "过度交易",
      profitFactor: "盈利因子", expectancy: "期望值",
      noData: "此期间无交易数据。",
      hourlyNote: "按小时(UTC)的均盈亏与交易量",
      holdNote: "每笔交易结果的平均持仓时长",
      winHold: "盈利持仓", lossHold: "亏损持仓",
      edgeAmplifier: "优势放大", costlyHabit: "代价习惯", neutral: "中性",
    },
    common: {
      loading: "加载中…", noData: "无数据",
      darkMode: "深色模式", lightMode: "浅色模式",
    },
  },
  ru: {
    appName: "ТрейдерБорд",
    nav: {
      dashboard: "Дашборд", calendar: "Календарь", heatmaps: "Тепловые карты",
      trades: "Сделки", behavior: "Поведение", risk: "Риск",
      pnlBreakdown: "Анализ P&L", trends: "Тренды", reports: "Отчеты",
      news: "Новости", fundamentals: "Фундаментал",
      import: "Импорт", sourceHealth: "Источник данных", settings: "Настройки",
      collapse: "Свернуть панель", expand: "Развернуть панель",
      sidebarMode: "Боковая панель", bannerMode: "Верхняя панель",
      analytics: "Аналитика", trading: "Трейдинг", data: "Данные", other: "Прочее"
    },
    lang: { en: "English", es: "Español", ar: "العربية", zh: "中文", ru: "Русский" },
    dashboard: {
      tabs: {
        overview: "Обзор",
        pnlBreakdown: "Анализ P&L",
        behavior: "Поведение",
        strategy: "Стратегия и активы",
        trends: "Тренды",
        heatmaps: "Тепловые карты"
      },
      netPnl: "Чистый P&L", winRate: "Винрейт", behaviorScore: "Балл поведения",
      disciplineSignal: "Дисциплина", daysTraded: "торг. дней",
      yearView: "Год", monthView: "Месяц",
      behaviorToggle: "Поведение", pnlToggle: "P&L",
      topMistakes: "Главные ошибки", bestPatterns: "Лучшие паттерны",
      onPlan: "По плану", slipping: "Ухудшение", offPlan: "Вне плана",
      avgScore: "ср.", noTrades: "Сделок в этом месяце нет.",
    },
    behavior: {
      title: "Движок поведения",
      subtitle: "Ваше психологическое преимущество — выявлено, измерено, применимо.",
      periods: { "7d": "7Д", "30d": "30Д", "3m": "3М", "1y": "1Г", all: "Всё время" },
      report: "Отчёт о поведении", patterns: "Обнаруженные паттерны",
      tagAttribution: "Атрибуция тегов", signals: "Сигналы дисциплины",
      hourly: "Активность за 24 часа", holdTime: "Среднее время удержания",
      peak: "Пиковое время", danger: "Опасная зона",
      winners: "Прибыльные", losers: "Убыточные", hours: "ч",
      tradesLabel: "сделок", avgPnl: "средний P&L", winRateLabel: "винрейт",
      revenge: "Реванш-трейды", overtrading: "Перебор сделок",
      profitFactor: "Профит-фактор", expectancy: "Матожидание",
      noData: "Нет данных о сделках за этот период.",
      hourlyNote: "Средний P&L и количество сделок по часам (UTC)",
      holdNote: "Среднее время удержания по результату сделки",
      winHold: "Прибыльные удерж.", lossHold: "Убыточные удерж.",
      edgeAmplifier: "Усилитель преимущества", costlyHabit: "Дорогая привычка", neutral: "Нейтрально",
    },
    common: {
      loading: "Загрузка…", noData: "Нет данных",
      darkMode: "Тёмная тема", lightMode: "Светлая тема",
    },
  },
  es: {
    appName: "TraderBoard",
    nav: {
      dashboard: "Panel", calendar: "Calendario", heatmaps: "Mapas de calor",
      trades: "Operaciones", behavior: "Comportamiento", risk: "Riesgo",
      pnlBreakdown: "Desglose P&L", trends: "Tendencias", reports: "Informes",
      news: "Noticias", fundamentals: "Fundamentos",
      import: "Importar", sourceHealth: "Estado de fuente", settings: "Ajustes",
      collapse: "Contraer barra", expand: "Expandir barra",
      sidebarMode: "Barra lateral", bannerMode: "Barra superior",
      analytics: "Analítica", trading: "Trading", data: "Datos", other: "Otros"
    },
    lang: { en: "English", es: "Español", ar: "العربية", zh: "中文", ru: "Русский" },
    dashboard: {
      tabs: {
        overview: "Resumen",
        pnlBreakdown: "Desglose P&L",
        behavior: "Comportamiento",
        strategy: "Estrategia y Activos",
        trends: "Tendencias",
        heatmaps: "Mapas de calor"
      },
      netPnl: "PnL Neto", winRate: "Tasa de acierto", behaviorScore: "Puntuación de conducta",
      disciplineSignal: "Señal de disciplina", daysTraded: "días operados",
      yearView: "Año", monthView: "Mes",
      behaviorToggle: "Conducta", pnlToggle: "P&L",
      topMistakes: "Principales errores", bestPatterns: "Mejores patrones",
      onPlan: "Según plan", slipping: "Bajando", offPlan: "Fuera de plan",
      avgScore: "prom", noTrades: "Sin operaciones este mes.",
    },
    behavior: {
      title: "Motor de Comportamiento",
      subtitle: "Tu ventaja psicológica: identificada, medida y accionable.",
      periods: { "7d": "7D", "30d": "30D", "3m": "3M", "1y": "1A", all: "Todo" },
      report: "Informe de conducta", patterns: "Patrones detectados",
      tagAttribution: "Atribución de etiquetas", signals: "Señales de disciplina",
      hourly: "Actividad 24h", holdTime: "Tiempo de retención promedio",
      peak: "Hora pico", danger: "Zona de peligro",
      winners: "Ganadores", losers: "Perdedores", hours: "h",
      tradesLabel: "operaciones", avgPnl: "PnL prom", winRateLabel: "tasa acierto",
      revenge: "Tasa de venganza", overtrading: "Sobreoperación",
      profitFactor: "Factor de beneficio", expectancy: "Expectativa",
      noData: "Sin datos para este periodo.",
      hourlyNote: "PnL promedio y conteo por hora (UTC)",
      holdNote: "Duración promedio por resultado",
      winHold: "Retención ganadores", lossHold: "Retención perdedores",
      edgeAmplifier: "Amplificador de ventaja", costlyHabit: "Hábito costoso", neutral: "Neutral",
    },
    common: {
      loading: "Cargando...", noData: "Sin datos",
      darkMode: "Modo Oscuro", lightMode: "Modo Claro",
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
    if (cur == null || typeof cur !== "object") return path;
    cur = cur[p];
  }
  return typeof cur === "string" ? cur : path;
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

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    const stored = localStorage.getItem("tb_lang") as Lang | null;
    return stored && ["en", "es", "ar", "zh", "ru"].includes(stored) ? stored : "en";
  });

  const setLang = (l: Lang) => {
    setLangState(l);
    localStorage.setItem("tb_lang", l);
  };

  const dir: "ltr" | "rtl" = lang === "ar" ? "rtl" : "ltr";

  useEffect(() => {
    document.documentElement.dir = dir;
    document.documentElement.lang = lang;
  }, [lang, dir]);

  const t = (key: string): string => getNestedValue(T[lang], key) || getNestedValue(T["en"], key) || key;

  return (
    <I18nContext.Provider value={{ lang, setLang, t, dir }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
