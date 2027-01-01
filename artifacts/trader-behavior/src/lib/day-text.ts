import { useI18n } from "@/lib/i18n";
import { fill, inWords } from "./say";

/** Text of the day page (pages/DayView.tsx) that is not in i18n.tsx's "dayview". {braces} are filled in. */
const en = {
  back: "Back to calendar", prevDay: "Previous day", nextDay: "Next day",
  result: "Net P&L", trades: "Finished trades", wonLost: "{w} won · {l} lost", winRate: "Win rate",
  fees: "Fees", best: "Best trade", worst: "Toughest trade", stillOpen: "{n} still open",
  habitsTitle: "Habits seen this day",
  habitsNone: "None of the habits TraderBoard checks showed up in this day's trades.",
  habitsCost: "Trades with a habit made {v} this day.",
  habitTrades: "{n} trades", habitTrade: "1 trade",
  tradesTitle: "Trades", time: "Opened", coin: "Coin", side: "Side", size: "Size", prices: "Entry → exit",
  held: "Held", resultCol: "Result", open: "Open", long: "Long", short: "Short",
  min: "{n} min", hours: "{h} h {m} min", days: "{d} d {h} h",
  noTrades: "No trades on this day.", addTrade: "Add a trade by hand", importTrades: "Import trades",
  notesTitle: "Your notes for this day", research: "Why these habits matter",
  filters: "Filter", all: "All", outcome: "Result", won: "Won", lost: "Lost", market: "Market", habit: "Habit", anyHabit: "Any habit", noHabit: "No habit", showing: "Showing {n} of {m} trades · result {v}", clear: "Clear filters", sort: "Sort", byTime: "Time", byResult: "Result", noMatch: "No trades match these filters.", dayAtGlance: "How was the day?",
  failed: "This day could not be loaded.", retry: "Try again",
};
export type DayText = typeof en;

const ar: DayText = {
  back: "الرجوع إلى التقويم", prevDay: "اليوم السابق", nextDay: "اليوم التالي",
  result: "صافي الربح", trades: "الصفقات المغلقة", wonLost: "{w} رابحة · {l} خاسرة", winRate: "نسبة النجاح",
  fees: "الرسوم", best: "أفضل صفقة", worst: "أصعب صفقة", stillOpen: "[n|صفقة واحدة ما زالت مفتوحة|صفقتان ما زالتا مفتوحتين|# صفقات ما زالت مفتوحة|# صفقة ما زالت مفتوحة]",
  habitsTitle: "العادات التي ظهرت في هذا اليوم",
  habitsNone: "لم تظهر أي من العادات التي يفحصها TraderBoard في صفقات هذا اليوم.",
  habitsCost: "الصفقات التي ظهرت فيها عادة حققت {v} في هذا اليوم.",
  habitTrades: "[n|صفقة واحدة|صفقتان|# صفقات|# صفقة]", habitTrade: "صفقة واحدة",
  tradesTitle: "الصفقات", time: "الفتح", coin: "العملة", side: "الاتجاه", size: "الحجم", prices: "الدخول ← الخروج",
  held: "المدة", resultCol: "النتيجة", open: "مفتوحة", long: "لونق", short: "شورت",
  min: "{n} د", hours: "{h} س {m} د", days: "[d|يوم|يومان|# أيام|# يومًا] و{h} س",
  noTrades: "لا توجد صفقات في هذا اليوم.", addTrade: "أضف صفقة يدويًا", importTrades: "استيراد الصفقات",
  notesTitle: "ملاحظاتك عن هذا اليوم", research: "ليش هذه العادات مهمة",
  filters: "الفلاتر", all: "الكل", outcome: "النتيجة", won: "رابحة", lost: "خاسرة", market: "السوق", habit: "العادة", anyHabit: "أي عادة", noHabit: "بدون عادة", showing: "تُعرض {n} من [m|صفقة واحدة|صفقتين|# صفقات|# صفقة] · النتيجة {v}", clear: "مسح الفلاتر", sort: "الترتيب", byTime: "الوقت", byResult: "النتيجة", noMatch: "لا توجد صفقات تطابق هذه الفلاتر.", dayAtGlance: "كيف كان اليوم؟",
  failed: "تعذّر تحميل هذا اليوم.", retry: "جرّب مرة ثانية",
};

const tr: DayText = {
  back: "Takvime dön", prevDay: "Önceki gün", nextDay: "Sonraki gün",
  result: "Net K/Z", trades: "Kapanan işlemler", wonLost: "{w} kazanan · {l} kaybeden", winRate: "Kazanma oranı",
  fees: "Ücretler", best: "En iyi işlem", worst: "En zor işlem", stillOpen: "{n} hâlâ açık",
  habitsTitle: "Bu gün görülen alışkanlıklar",
  habitsNone: "TraderBoard'un kontrol ettiği alışkanlıkların hiçbiri bu günün işlemlerinde görülmedi.",
  habitsCost: "Alışkanlık görülen işlemler bu gün {v} getirdi.",
  habitTrades: "{n} işlem", habitTrade: "1 işlem",
  tradesTitle: "İşlemler", time: "Açılış", coin: "Coin", side: "Yön", size: "Büyüklük", prices: "Giriş → çıkış",
  held: "Süre", resultCol: "Sonuç", open: "Açık", long: "Long", short: "Short",
  min: "{n} dk", hours: "{h} sa {m} dk", days: "{d} gün {h} sa",
  noTrades: "Bu günde işlem yok.", addTrade: "Elle işlem ekle", importTrades: "İşlemleri içe aktar",
  notesTitle: "Bu güne ait notların", research: "Bu alışkanlıklar neden önemli",
  filters: "Filtre", all: "Tümü", outcome: "Sonuç", won: "Kazanan", lost: "Kaybeden", market: "Piyasa", habit: "Alışkanlık", anyHabit: "Herhangi bir alışkanlık", noHabit: "Alışkanlık yok", showing: "{m} işlemin {n} tanesi gösteriliyor · sonuç {v}", clear: "Filtreleri temizle", sort: "Sırala", byTime: "Saat", byResult: "Sonuç", noMatch: "Bu filtrelere uyan işlem yok.", dayAtGlance: "Gün nasıldı?",
  failed: "Bu gün yüklenemedi.", retry: "Tekrar dene",
};

const zh: DayText = {
  back: "返回日历", prevDay: "前一天", nextDay: "后一天",
  result: "净损益", trades: "已完成交易", wonLost: "{w} 盈 · {l} 亏", winRate: "胜率",
  fees: "手续费", best: "最佳交易", worst: "最艰难的交易", stillOpen: "{n} 笔仍持仓",
  habitsTitle: "当天出现的习惯",
  habitsNone: "当天的交易中没有出现 TraderBoard 检查的习惯。",
  habitsCost: "带有习惯的交易当天结果为 {v}。",
  habitTrades: "{n} 笔交易", habitTrade: "1 笔交易",
  tradesTitle: "交易", time: "开仓", coin: "币种", side: "方向", size: "数量", prices: "入场 → 出场",
  held: "持有", resultCol: "结果", open: "持仓中", long: "多", short: "空",
  min: "{n} 分钟", hours: "{h} 小时 {m} 分", days: "{d} 天 {h} 小时",
  noTrades: "当天没有交易。", addTrade: "手动添加交易", importTrades: "导入交易",
  notesTitle: "你对当天的记录", research: "这些习惯为什么重要",
  filters: "筛选", all: "全部", outcome: "结果", won: "盈利", lost: "亏损", market: "市场", habit: "习惯", anyHabit: "有任一习惯", noHabit: "无习惯", showing: "显示 {m} 笔中的 {n} 笔 · 结果 {v}", clear: "清除筛选", sort: "排序", byTime: "时间", byResult: "结果", noMatch: "没有符合筛选条件的交易。", dayAtGlance: "这一天怎么样？",
  failed: "无法加载这一天。", retry: "重试",
};

const ru: DayText = {
  back: "Назад к календарю", prevDay: "Предыдущий день", nextDay: "Следующий день",
  result: "Чистая P&L", trades: "Закрытые сделки", wonLost: "{w} в плюс · {l} в минус", winRate: "Доля прибыльных",
  fees: "Комиссии", best: "Лучшая сделка", worst: "Самая трудная сделка", stillOpen: "ещё открыто: {n}",
  habitsTitle: "Привычки в этот день",
  habitsNone: "В сделках этого дня не было привычек, которые проверяет TraderBoard.",
  habitsCost: "Сделки с привычкой дали {v} в этот день.",
  habitTrades: "сделок: {n}", habitTrade: "1 сделка",
  tradesTitle: "Сделки", time: "Открыта", coin: "Монета", side: "Сторона", size: "Размер", prices: "Вход → выход",
  held: "Держал", resultCol: "Итог", open: "Открыта", long: "Лонг", short: "Шорт",
  min: "{n} мин", hours: "{h} ч {m} мин", days: "{d} д {h} ч",
  noTrades: "В этот день сделок нет.", addTrade: "Добавить сделку вручную", importTrades: "Импорт сделок",
  notesTitle: "Ваши заметки за день", research: "Почему эти привычки важны",
  filters: "Фильтр", all: "Все", outcome: "Итог", won: "В плюс", lost: "В минус", market: "Рынок", habit: "Привычка", anyHabit: "Любая привычка", noHabit: "Без привычек", showing: "Показано {n} из [m|# сделки|# сделок|# сделок] · итог {v}", clear: "Сбросить фильтры", sort: "Сортировка", byTime: "Время", byResult: "Итог", noMatch: "Нет сделок под эти фильтры.", dayAtGlance: "Как прошёл день?",
  failed: "Не удалось загрузить день.", retry: "Повторить",
};

const es: DayText = {
  back: "Volver al calendario", prevDay: "Día anterior", nextDay: "Día siguiente",
  result: "P&L neto", trades: "Operaciones cerradas", wonLost: "[w|# ganada|# ganadas] · [l|# perdida|# perdidas]", winRate: "Tasa de acierto",
  fees: "Comisiones", best: "Mejor operación", worst: "Operación más difícil", stillOpen: "[n|# aún abierta|# aún abiertas]",
  habitsTitle: "Hábitos vistos este día",
  habitsNone: "Ninguno de los hábitos que revisa TraderBoard apareció en las operaciones de este día.",
  habitsCost: "Las operaciones con un hábito dieron {v} este día.",
  habitTrades: "[n|# operación|# operaciones]", habitTrade: "1 operación",
  tradesTitle: "Operaciones", time: "Apertura", coin: "Moneda", side: "Lado", size: "Tamaño", prices: "Entrada → salida",
  held: "Duración", resultCol: "Resultado", open: "Abierta", long: "Largo", short: "Corto",
  min: "{n} min", hours: "{h} h {m} min", days: "{d} d {h} h",
  noTrades: "No hay operaciones este día.", addTrade: "Añadir operación a mano", importTrades: "Importar operaciones",
  notesTitle: "Tus notas de este día", research: "Por qué importan estos hábitos",
  filters: "Filtrar", all: "Todas", outcome: "Resultado", won: "Ganadas", lost: "Perdidas", market: "Mercado", habit: "Hábito", anyHabit: "Cualquier hábito", noHabit: "Sin hábito", showing: "Mostrando {n} de [m|# operación|# operaciones] · resultado {v}", clear: "Quitar filtros", sort: "Orden", byTime: "Hora", byResult: "Resultado", noMatch: "Ninguna operación coincide con estos filtros.", dayAtGlance: "¿Qué tal fue el día?",
  failed: "No se pudo cargar este día.", retry: "Reintentar",
};

const ko: DayText = {
  back: "캘린더로 돌아가기",
  prevDay: "이전 날",
  nextDay: "다음 날",
  result: "순손익",
  trades: "종료된 거래",
  wonLost: "수익 {w} · 손실 {l}",
  winRate: "승률",
  fees: "수수료",
  best: "최고의 거래",
  worst: "가장 힘들었던 거래",
  stillOpen: "{n}건 보유 중",
  habitsTitle: "이날 나타난 습관",
  habitsNone: "이날 거래에서는 TraderBoard가 확인하는 습관이 나타나지 않았습니다.",
  habitsCost: "이날 습관이 나타난 거래의 결과: {v}.",
  habitTrades: "거래 {n}건",
  habitTrade: "거래 1건",
  tradesTitle: "거래",
  time: "진입",
  coin: "코인",
  side: "방향",
  size: "크기",
  prices: "진입 → 청산",
  held: "보유",
  resultCol: "결과",
  open: "보유 중",
  long: "롱",
  short: "숏",
  min: "{n}분",
  hours: "{h}시간 {m}분",
  days: "{d}일 {h}시간",
  noTrades: "이날은 거래가 없습니다.",
  addTrade: "거래 직접 추가",
  importTrades: "거래 가져오기",
  notesTitle: "이날의 메모",
  research: "이런 습관이 중요한 이유",
  filters: "필터",
  all: "전체",
  outcome: "결과",
  won: "수익",
  lost: "손실",
  market: "시장",
  habit: "습관",
  anyHabit: "습관 있음",
  noHabit: "습관 없음",
  showing: "전체 {m}건 중 {n}건 · 결과 {v}",
  clear: "필터 지우기",
  sort: "정렬",
  byTime: "시간",
  byResult: "결과",
  noMatch: "필터에 맞는 거래가 없습니다.",
  dayAtGlance: "하루가 어땠나요?",
  failed: "이날을 불러오지 못했습니다.",
  retry: "다시 시도",
};

const TEXT = { en, ar, tr, zh, ru, es, ko };
export type DayKey = keyof DayText;

export function useDayTemplate() {
  const { lang } = useI18n();
  const text = TEXT[lang as keyof typeof TEXT] ?? inWords(en);
  return (key: DayKey) => text[key] ?? en[key];
}

export function useDayText() {
  const raw = useDayTemplate();
  return (key: DayKey, vars: Record<string, string | number> = {}) =>
    fill(raw(key), vars);
}
