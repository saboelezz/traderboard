import { useI18n } from "@/lib/i18n";
import { fill, inWords } from "./say";

/** Text of the Calendar page (pages/Calendar.tsx). Words in {braces} are filled in by the page. */
const en = {
  legendStrength: "Stronger color = bigger result.",
  weekN: "Week {n}",
  wk: "Wk",
  question: "How did each day, month and year go? Open any day to look closer.",
  year: "Year", month: "Month", prev: "Previous", next: "Next",
  pickYear: "Choose a year", pickMonth: "Choose a month",
  bestMonth: "Best month", worstMonth: "Toughest month", bestDay: "Best day", worstDay: "Toughest day",
  week: "Week",
  noTradesYear: "No finished trades in {y}.", noTradesMonth: "No finished trades in this month.",
  profit: "Profit", loss: "Loss", none: "No trades",
  openDay: "Open the day", openMonth: "Open {m}", afterFees: "After fees, by the day each trade was opened.",
  failed: "The calendar could not be loaded.", retry: "Try again",
};
export type CalendarText = typeof en;

const ar: CalendarText = {
  legendStrength: "كلما قوي اللون كبرت النتيجة.",
  weekN: "الأسبوع {n}",
  wk: "أسبوع",
  question: "كيف كان كل يوم وشهر وسنة؟ افتح أي يوم لتشوف صفقاته.",
  year: "سنة", month: "شهر", prev: "السابق", next: "التالي",
  pickYear: "اختر السنة", pickMonth: "اختر الشهر",
  bestMonth: "أفضل شهر", worstMonth: "أصعب شهر", bestDay: "أفضل يوم", worstDay: "أصعب يوم",
  week: "الأسبوع",
  noTradesYear: "لا توجد صفقات مغلقة في {y}.", noTradesMonth: "لا توجد صفقات مغلقة في هذا الشهر.",
  profit: "ربح", loss: "خسارة", none: "لا توجد صفقات",
  openDay: "افتح اليوم", openMonth: "افتح {m}", afterFees: "بعد الرسوم، حسب يوم فتح كل صفقة.",
  failed: "تعذّر تحميل التقويم.", retry: "جرّب مرة ثانية",
};

const tr: CalendarText = {
  legendStrength: "Daha koyu renk = daha büyük sonuç.",
  weekN: "{n}. hafta",
  wk: "Hf",
  question: "Her gün, ay ve yıl nasıl geçti? İşlemlerini görmek için herhangi bir günü aç.",
  year: "Yıl", month: "Ay", prev: "Önceki", next: "Sonraki",
  pickYear: "Yıl seç", pickMonth: "Ay seç",
  bestMonth: "En iyi ay", worstMonth: "En zor ay", bestDay: "En iyi gün", worstDay: "En zor gün",
  week: "Hafta",
  noTradesYear: "{y} yılında kapanan işlem yok.", noTradesMonth: "Bu ayda kapanan işlem yok.",
  profit: "Kâr", loss: "Zarar", none: "İşlem yok",
  openDay: "Günü aç", openMonth: "Aç: {m}", afterFees: "Ücretlerden sonra, her işlemin açıldığı güne göre.",
  failed: "Takvim yüklenemedi.", retry: "Tekrar dene",
};

const zh: CalendarText = {
  legendStrength: "颜色越深 = 结果越大。",
  weekN: "第 {n} 周",
  wk: "周",
  question: "每一天、每个月、每一年表现如何？打开任意一天查看当天交易。",
  year: "年", month: "月", prev: "上一个", next: "下一个",
  pickYear: "选择年份", pickMonth: "选择月份",
  bestMonth: "最佳月份", worstMonth: "最艰难的月份", bestDay: "最佳一天", worstDay: "最艰难的一天",
  week: "周",
  noTradesYear: "{y} 年没有已完成的交易。", noTradesMonth: "本月没有已完成的交易。",
  profit: "盈利", loss: "亏损", none: "无交易",
  openDay: "打开这一天", openMonth: "打开{m}", afterFees: "扣除手续费后，按每笔交易的开仓日计算。",
  failed: "无法加载日历。", retry: "重试",
};

const ru: CalendarText = {
  legendStrength: "Ярче цвет = крупнее результат.",
  weekN: "Неделя {n}",
  wk: "Нед",
  question: "Как прошёл каждый день, месяц и год? Откройте любой день, чтобы увидеть сделки.",
  year: "Год", month: "Месяц", prev: "Назад", next: "Вперёд",
  pickYear: "Выберите год", pickMonth: "Выберите месяц",
  bestMonth: "Лучший месяц", worstMonth: "Самый трудный месяц", bestDay: "Лучший день", worstDay: "Самый трудный день",
  week: "Неделя",
  noTradesYear: "В {y} году нет закрытых сделок.", noTradesMonth: "В этом месяце нет закрытых сделок.",
  profit: "Прибыль", loss: "Убыток", none: "Нет сделок",
  openDay: "Открыть день", openMonth: "Открыть: {m}", afterFees: "После комиссий, по дню открытия каждой сделки.",
  failed: "Не удалось загрузить календарь.", retry: "Повторить",
};

const es: CalendarText = {
  legendStrength: "Color más intenso = resultado mayor.",
  weekN: "Semana {n}",
  wk: "Sem",
  question: "¿Cómo fue cada día, mes y año? Abre cualquier día para ver sus operaciones.",
  year: "Año", month: "Mes", prev: "Anterior", next: "Siguiente",
  pickYear: "Elige un año", pickMonth: "Elige un mes",
  bestMonth: "Mejor mes", worstMonth: "Mes más difícil", bestDay: "Mejor día", worstDay: "Día más difícil",
  week: "Semana",
  noTradesYear: "No hay operaciones cerradas en {y}.", noTradesMonth: "No hay operaciones cerradas este mes.",
  profit: "Ganancia", loss: "Pérdida", none: "Sin operaciones",
  openDay: "Abrir el día", openMonth: "Abrir {m}", afterFees: "Después de comisiones, según el día en que se abrió cada operación.",
  failed: "No se pudo cargar el calendario.", retry: "Reintentar",
};

const ko: CalendarText = {
  legendStrength: "색이 진할수록 결과가 큽니다.",
  weekN: "{n}주차",
  wk: "주",
  question: "하루, 한 달, 한 해가 각각 어땠나요? 날짜를 열면 그날의 거래가 보입니다.",
  year: "연",
  month: "월",
  prev: "이전",
  next: "다음",
  pickYear: "연도 선택",
  pickMonth: "월 선택",
  bestMonth: "최고의 달",
  worstMonth: "가장 힘든 달",
  bestDay: "최고의 날",
  worstDay: "가장 힘든 날",
  week: "주",


  noTradesYear: "{y}년에는 종료된 거래가 없습니다.",
  noTradesMonth: "이번 달에는 종료된 거래가 없습니다.",
  profit: "수익",
  loss: "손실",
  none: "거래 없음",
  openDay: "그날 열기",
  openMonth: "{m} 열기",
  afterFees: "수수료 차감 후, 거래를 시작한 날 기준입니다.",
  failed: "캘린더를 불러오지 못했습니다.",
  retry: "다시 시도",
};

const TEXT = { en, ar, tr, zh, ru, es, ko };

export function useCalendarText() {
  const { lang } = useI18n();
  const text = TEXT[lang as keyof typeof TEXT] ?? inWords(en);
  return (key: keyof CalendarText, vars: Record<string, string | number> = {}) =>
    fill(text[key] ?? en[key], vars);
}
