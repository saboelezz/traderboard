import { useI18n } from "@/lib/i18n";

/**
 * Text of the review page (pages/Review.tsx). Words in {braces} are filled in by the page.
 * Counts are written as "Trades: 3", so no language needs plural rules.
 */
const en = {
  title: "Review", subtitle: "What you did, how it went and how you felt, for any period.",
  week: "Week", month: "Month", quarter: "Quarter", custom: "Your dates", apply: "Show",
  prev: "Previous period", next: "Next period", from: "From", to: "To", quarterLabel: "Q{q} {year}",
  badRange: "Choose a start date on or before the end date, at most a year apart.",
  failed: "The review could not be loaded. Please try again.", retry: "Try again",
  empty: "No trades in this period.", latest: "Your latest trade was on {date}.", goThere: "Show that period",
  result: "Result after fees", winRate: "Win rate", finished: "Finished trades", days: "Trading days", fees: "Fees paid",
  beforeSoFar: "Same days of the period before: {v}",
  before: "Period before: {v}", stillOpen: "Still open: {n}", bestDay: "Best day", worstDay: "Worst day",
  standout: "What stood out",
  standoutIntro: "Your trades in this period, checked for five behaviours that research links to losing money. One period does not make a habit: the behaviour report tests your whole history.",
  openReport: "Open the behaviour report", costliest: "Cost you the most",
  quick_after_loss: "Trading again soon after a loss", quick_after_lossRule: "Opened within {minutes} minutes after a losing trade closed.",
  bigger_after_loss: "Bigger trades after a loss", bigger_after_lossRule: "At least {times} times your usual size, within a day after a loss.",
  held_losers: "Holding losers too long", held_losersRule: "Losing trades kept open more than {times} times as long as your typical winner ({winner}).",
  busy_days: "Unusually busy days", busy_daysRule: "Days with at least {times} times your usual number of trades (usually {usual} a day).",
  late_night: "Late-night trades", late_nightRule: "Opened between midnight and 6 am, your time.",
  tradesN: "Trades: {n}", netV: "Result: {v}", avgVs: "Average per trade: {a} · your other trades: {b}",
  rateVs: "Win rate: {a} · your other trades: {b}", tooFew: "Too few trades to compare yet. At least {n} on each side are needed.",
  notSeen: "Not seen in this period:",
  feelTitle: "Mood, sleep and plan", feelCoverage: "Days with a note: {a} of {b} trading days.",
  feelEmpty: "Add a short note on your trading days to see how your mood, sleep and plan relate to your results.",
  writeNote: "Write a note for {date}", fewDays: "Based on only a few days. Read it as a hint, not a rule.",
  mood: "Mood", sleep: "Sleep", plan: "Kept to my plan", yes: "Yes", no: "No",
  colDays: "Days", colAvgDay: "Average day",
  weekdayTitle: "By day of the week", colWeekday: "Day", colTrades: "Trades", colWonLost: "Won / lost", colResult: "Result",
  daysTitle: "Day by day", colDate: "Date", colFees: "Fees", colStoodOut: "Stood out", colNote: "Note",
  openDay: "Open day", noNote: "No note", minutes: "{n} min", hours: "{n} h", daysShort: "{n} d",
  short_quick_after_loss: "Soon after loss", short_bigger_after_loss: "Bigger after loss", short_held_losers: "Held loser",
  short_busy_days: "Busy day", short_late_night: "Late night",
};

type Text = typeof en;

const ar: Text = {
  title: "المراجعة", subtitle: "ماذا فعلت، وكيف كانت النتيجة، وبماذا شعرت، لأي فترة تختارها.",
  week: "أسبوع", month: "شهر", quarter: "ربع سنة", custom: "تواريخ تختارها", apply: "عرض",
  prev: "الفترة السابقة", next: "الفترة التالية", from: "من", to: "إلى", quarterLabel: "الربع {q} من {year}",
  badRange: "اختر تاريخ بداية قبل تاريخ النهاية أو مساويًا له، والفرق بينهما سنة على الأكثر.",
  failed: "تعذّر تحميل المراجعة. حاول مرة أخرى.", retry: "إعادة المحاولة",
  empty: "لا توجد صفقات في هذه الفترة.", latest: "آخر صفقة لك كانت في {date}.", goThere: "عرض تلك الفترة",
  result: "النتيجة بعد الرسوم", winRate: "نسبة الربح", finished: "الصفقات المغلقة", days: "أيام التداول", fees: "الرسوم المدفوعة",
  beforeSoFar: "الأيام نفسها من الفترة السابقة: {v}",
  before: "الفترة السابقة: {v}", stillOpen: "ما زالت مفتوحة: {n}", bestDay: "أفضل يوم", worstDay: "أسوأ يوم",
  standout: "ما لفت الانتباه",
  standoutIntro: "صفقاتك في هذه الفترة مفحوصة بحثًا عن خمسة سلوكيات تربطها الأبحاث بالخسارة. فترة واحدة لا تصنع عادة: تقرير السلوك يفحص تاريخك كاملًا.",
  openReport: "فتح تقرير السلوك", costliest: "الأكثر كلفة عليك",
  quick_after_loss: "العودة للتداول سريعًا بعد الخسارة", quick_after_lossRule: "صفقات فُتحت خلال {minutes} دقيقة من إغلاق صفقة خاسرة.",
  bigger_after_loss: "صفقات أكبر بعد الخسارة", bigger_after_lossRule: "حجمها مرة ونصف حجمك المعتاد على الأقل، خلال يوم من خسارة.",
  held_losers: "إبقاء الصفقات الخاسرة مفتوحة طويلًا", held_losersRule: "صفقات خاسرة بقيت مفتوحة أكثر من ضعف مدة صفقتك الرابحة المعتادة ({winner}).",
  busy_days: "أيام تداول مزدحمة على غير عادتك", busy_daysRule: "أيام فيها ضعف عدد صفقاتك المعتاد على الأقل (عادةً {usual} في اليوم).",
  late_night: "صفقات آخر الليل", late_nightRule: "فُتحت بين منتصف الليل والسادسة صباحًا بتوقيتك.",
  tradesN: "الصفقات: {n}", netV: "النتيجة: {v}", avgVs: "المتوسط لكل صفقة: {a} · صفقاتك الأخرى: {b}",
  rateVs: "نسبة الربح: {a} · صفقاتك الأخرى: {b}", tooFew: "الصفقات قليلة للمقارنة حتى الآن. يلزم {n} على الأقل في كل جانب.",
  notSeen: "لم يظهر في هذه الفترة:",
  feelTitle: "المزاج والنوم والخطة", feelCoverage: "أيام فيها ملاحظة: {a} من {b} أيام تداول.",
  feelEmpty: "أضف ملاحظة قصيرة في أيام تداولك لترى علاقة مزاجك ونومك والتزامك بالخطة بنتائجك.",
  writeNote: "اكتب ملاحظة ليوم {date}", fewDays: "مبنية على أيام قليلة. اعتبرها إشارة لا قاعدة.",
  mood: "المزاج", sleep: "النوم", plan: "التزمت بخطتي", yes: "نعم", no: "لا",
  colDays: "الأيام", colAvgDay: "متوسط اليوم",
  weekdayTitle: "حسب أيام الأسبوع", colWeekday: "اليوم", colTrades: "الصفقات", colWonLost: "رابحة / خاسرة", colResult: "النتيجة",
  daysTitle: "يومًا بيوم", colDate: "التاريخ", colFees: "الرسوم", colStoodOut: "ما لفت الانتباه", colNote: "الملاحظة",
  openDay: "فتح اليوم", noNote: "لا توجد ملاحظة", minutes: "{n} دقيقة", hours: "{n} ساعة", daysShort: "{n} يوم",
  short_quick_after_loss: "سريعًا بعد خسارة", short_bigger_after_loss: "أكبر بعد خسارة", short_held_losers: "خاسرة طال بقاؤها",
  short_busy_days: "يوم مزدحم", short_late_night: "آخر الليل",
};

const zh: Text = {
  title: "复盘", subtitle: "任意时间段内：你做了什么、结果如何、感受怎样。",
  week: "周", month: "月", quarter: "季度", custom: "自选日期", apply: "显示",
  prev: "上一时段", next: "下一时段", from: "从", to: "到", quarterLabel: "{year} 年第 {q} 季度",
  badRange: "开始日期不能晚于结束日期，且间隔不超过一年。",
  failed: "复盘加载失败，请重试。", retry: "重试",
  empty: "这个时段没有交易。", latest: "你最近一笔交易在 {date}。", goThere: "查看那个时段",
  result: "扣费后盈亏", winRate: "胜率", finished: "已平仓交易", days: "交易天数", fees: "已付手续费",
  beforeSoFar: "上一时段同期：{v}",
  before: "上一时段：{v}", stillOpen: "仍未平仓：{n}", bestDay: "最好的一天", worstDay: "最差的一天",
  standout: "值得注意的地方",
  standoutIntro: "检查了你这个时段的交易里是否出现五种研究表明与亏损有关的行为。一个时段不等于习惯：行为报告会检验你的全部历史。",
  openReport: "打开行为报告", costliest: "代价最大",
  quick_after_loss: "亏损后很快再次交易", quick_after_lossRule: "在一笔亏损交易平仓后 {minutes} 分钟内开仓。",
  bigger_after_loss: "亏损后加大仓位", bigger_after_lossRule: "亏损后一天内，仓位至少是平时的 {times} 倍。",
  held_losers: "亏损单拿得太久", held_losersRule: "亏损交易持仓时间超过你平常盈利单（{winner}）的 {times} 倍。",
  busy_days: "交易异常频繁的日子", busy_daysRule: "当天交易次数至少是平时的 {times} 倍（平时每天 {usual} 笔）。",
  late_night: "深夜交易", late_nightRule: "在你当地时间午夜至早上 6 点之间开仓。",
  tradesN: "交易：{n}", netV: "盈亏：{v}", avgVs: "每笔平均：{a} · 你的其他交易：{b}",
  rateVs: "胜率：{a} · 你的其他交易：{b}", tooFew: "交易太少，暂时无法比较。两边各需要至少 {n} 笔。",
  notSeen: "本时段未出现：",
  feelTitle: "情绪、睡眠和计划", feelCoverage: "有笔记的日子：{a} / {b} 个交易日。",
  feelEmpty: "在交易日写一条简短笔记，就能看到情绪、睡眠和是否按计划与结果的关系。",
  writeNote: "为 {date} 写笔记", fewDays: "只基于少数几天，仅供参考，不是规律。",
  mood: "情绪", sleep: "睡眠", plan: "按计划执行", yes: "是", no: "否",
  colDays: "天数", colAvgDay: "日均",
  weekdayTitle: "按星期", colWeekday: "星期", colTrades: "交易", colWonLost: "盈 / 亏", colResult: "盈亏",
  daysTitle: "逐日", colDate: "日期", colFees: "手续费", colStoodOut: "值得注意", colNote: "笔记",
  openDay: "打开当天", noNote: "无笔记", minutes: "{n} 分钟", hours: "{n} 小时", daysShort: "{n} 天",
  short_quick_after_loss: "亏损后很快", short_bigger_after_loss: "亏损后加仓", short_held_losers: "亏损单拿太久",
  short_busy_days: "频繁交易", short_late_night: "深夜",
};

const ru: Text = {
  title: "Обзор", subtitle: "Что вы делали, чем это закончилось и как вы себя чувствовали — за любой период.",
  week: "Неделя", month: "Месяц", quarter: "Квартал", custom: "Свои даты", apply: "Показать",
  prev: "Предыдущий период", next: "Следующий период", from: "С", to: "По", quarterLabel: "{q}-й квартал {year}",
  badRange: "Дата начала должна быть не позже даты конца, а разница — не больше года.",
  failed: "Не удалось загрузить обзор. Попробуйте ещё раз.", retry: "Повторить",
  empty: "В этом периоде нет сделок.", latest: "Ваша последняя сделка была {date}.", goThere: "Показать тот период",
  result: "Результат после комиссий", winRate: "Доля прибыльных", finished: "Закрытые сделки", days: "Торговые дни", fees: "Уплачено комиссий",
  beforeSoFar: "Те же дни прошлого периода: {v}",
  before: "Период до: {v}", stillOpen: "Ещё открыты: {n}", bestDay: "Лучший день", worstDay: "Худший день",
  standout: "Что выделилось",
  standoutIntro: "Сделки этого периода проверены на пять форм поведения, которые исследования связывают с убытками. Один период ещё не привычка: отчёт о поведении проверяет всю историю.",
  openReport: "Открыть отчёт о поведении", costliest: "Обошлось дороже всего",
  quick_after_loss: "Новая сделка сразу после убытка", quick_after_lossRule: "Открыта в течение {minutes} минут после закрытия убыточной сделки.",
  bigger_after_loss: "Более крупные сделки после убытка", bigger_after_lossRule: "Минимум в {times} раза больше обычного объёма, в течение дня после убытка.",
  held_losers: "Убыточные сделки держатся слишком долго", held_losersRule: "Убыточные сделки были открыты более чем в {times} раза дольше обычной прибыльной ({winner}).",
  busy_days: "Необычно загруженные дни", busy_daysRule: "Дни, когда сделок минимум в {times} раза больше обычного (обычно {usual} в день).",
  late_night: "Ночные сделки", late_nightRule: "Открыты с полуночи до 6 утра по вашему времени.",
  tradesN: "Сделок: {n}", netV: "Результат: {v}", avgVs: "В среднем на сделку: {a} · остальные ваши сделки: {b}",
  rateVs: "Доля прибыльных: {a} · остальные ваши сделки: {b}", tooFew: "Пока слишком мало сделок для сравнения. Нужно минимум {n} с каждой стороны.",
  notSeen: "Не встречалось в этом периоде:",
  feelTitle: "Настроение, сон и план", feelCoverage: "Дней с заметкой: {a} из {b} торговых дней.",
  feelEmpty: "Добавляйте короткую заметку в дни торговли, чтобы увидеть, как настроение, сон и план связаны с результатом.",
  writeNote: "Написать заметку за {date}", fewDays: "Всего несколько дней. Считайте это подсказкой, а не правилом.",
  mood: "Настроение", sleep: "Сон", plan: "Следовал плану", yes: "Да", no: "Нет",
  colDays: "Дни", colAvgDay: "Средний день",
  weekdayTitle: "По дням недели", colWeekday: "День", colTrades: "Сделки", colWonLost: "Прибыль / убыток", colResult: "Результат",
  daysTitle: "По дням", colDate: "Дата", colFees: "Комиссии", colStoodOut: "Выделилось", colNote: "Заметка",
  openDay: "Открыть день", noNote: "Нет заметки", minutes: "{n} мин", hours: "{n} ч", daysShort: "{n} дн",
  short_quick_after_loss: "Сразу после убытка", short_bigger_after_loss: "Крупнее после убытка", short_held_losers: "Долго держал убыток",
  short_busy_days: "Загруженный день", short_late_night: "Ночью",
};

const es: Text = {
  title: "Revisión", subtitle: "Qué hiciste, cómo te fue y cómo te sentiste, en cualquier periodo.",
  week: "Semana", month: "Mes", quarter: "Trimestre", custom: "Tus fechas", apply: "Mostrar",
  prev: "Periodo anterior", next: "Periodo siguiente", from: "Desde", to: "Hasta", quarterLabel: "T{q} {year}",
  badRange: "Elige una fecha de inicio igual o anterior a la final, con un año de diferencia como máximo.",
  failed: "No se pudo cargar la revisión. Inténtalo de nuevo.", retry: "Reintentar",
  empty: "No hay operaciones en este periodo.", latest: "Tu última operación fue el {date}.", goThere: "Ver ese periodo",
  result: "Resultado después de comisiones", winRate: "Tasa de acierto", finished: "Operaciones cerradas", days: "Días operados", fees: "Comisiones pagadas",
  beforeSoFar: "Mismos días del periodo anterior: {v}",
  before: "Periodo anterior: {v}", stillOpen: "Aún abiertas: {n}", bestDay: "Mejor día", worstDay: "Peor día",
  standout: "Lo que destacó",
  standoutIntro: "Revisamos tus operaciones de este periodo en busca de cinco conductas que la investigación relaciona con perder dinero. Un periodo no hace un hábito: el informe de comportamiento analiza todo tu historial.",
  openReport: "Abrir el informe de comportamiento", costliest: "Lo que más te costó",
  quick_after_loss: "Volver a operar justo después de perder", quick_after_lossRule: "Abiertas en los {minutes} minutos siguientes al cierre de una operación perdedora.",
  bigger_after_loss: "Operaciones más grandes después de perder", bigger_after_lossRule: "Al menos {times} veces tu tamaño habitual, en el día siguiente a una pérdida.",
  held_losers: "Mantener demasiado las perdedoras", held_losersRule: "Operaciones perdedoras abiertas más de {times} veces lo que dura tu ganadora típica ({winner}).",
  busy_days: "Días con mucha más actividad", busy_daysRule: "Días con al menos {times} veces tu número habitual de operaciones (normalmente {usual} al día).",
  late_night: "Operaciones de madrugada", late_nightRule: "Abiertas entre medianoche y las 6 de la mañana, tu hora.",
  tradesN: "Operaciones: {n}", netV: "Resultado: {v}", avgVs: "Media por operación: {a} · tus otras operaciones: {b}",
  rateVs: "Tasa de acierto: {a} · tus otras operaciones: {b}", tooFew: "Aún hay pocas operaciones para comparar. Hacen falta al menos {n} en cada lado.",
  notSeen: "No apareció en este periodo:",
  feelTitle: "Ánimo, sueño y plan", feelCoverage: "Días con nota: {a} de {b} días operados.",
  feelEmpty: "Añade una nota breve los días que operes para ver cómo se relacionan tu ánimo, tu sueño y tu plan con tus resultados.",
  writeNote: "Escribir una nota del {date}", fewDays: "Basado en pocos días. Tómalo como una pista, no como una regla.",
  mood: "Ánimo", sleep: "Sueño", plan: "Seguí mi plan", yes: "Sí", no: "No",
  colDays: "Días", colAvgDay: "Día medio",
  weekdayTitle: "Por día de la semana", colWeekday: "Día", colTrades: "Operaciones", colWonLost: "Ganadas / perdidas", colResult: "Resultado",
  daysTitle: "Día a día", colDate: "Fecha", colFees: "Comisiones", colStoodOut: "Destacó", colNote: "Nota",
  openDay: "Abrir día", noNote: "Sin nota", minutes: "{n} min", hours: "{n} h", daysShort: "{n} d",
  short_quick_after_loss: "Justo tras perder", short_bigger_after_loss: "Más grande tras perder", short_held_losers: "Perdedora mantenida",
  short_busy_days: "Día con mucha actividad", short_late_night: "Madrugada",
};

const TEXT = { en, ar, zh, ru, es };
export type ReviewKey = keyof Text;

/** The raw text with its {braces}, for sentences whose blanks are page elements. */
export function useReviewTemplate() {
  const { lang } = useI18n();
  const text = TEXT[lang] ?? en;
  return (key: ReviewKey) => text[key] ?? en[key];
}

export function useReviewText() {
  const { lang } = useI18n();
  const text = TEXT[lang] ?? en;
  return (key: ReviewKey, vars: Record<string, string | number> = {}) =>
    (text[key] ?? en[key]).replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
}
