import { useI18n } from "@/lib/i18n";
import { fill, inWords } from "./say";

/**
 * Text of the P&L Breakdown page (pages/PnlBreakdown.tsx). Habit names come from
 * review-text.ts, so this page, the dashboard and the Review page use the same words.
 * Words in {braces} are filled in by the page.
 */
const en = {
  habitsTotal: "Habit trades",
  otherRow: "Disciplined trades",
  winRateRow: "Win rate (net)",
  daysRow: "Trading days",
  total: "Total",
  openReview: "Open the review of this period",
  howFound: "How each habit is found",
  noTrades: "No trades yet. Import a file from your exchange to see where your money went.",
  importLink: "Import trades",
  failed: "The breakdown could not be loaded. Please try again.", retry: "Try again",
};

type Text = typeof en;

const ar: Text = {
  habitsTotal: "مجموع صفقات العادات",
  otherRow: "صفقات منضبطة",
  winRateRow: "نسبة النجاح (بعد الرسوم)",
  daysRow: "أيام التداول",
  total: "المجموع",
  openReview: "افتح مراجعة هذه الفترة",
  howFound: "كيف نكتشف كل عادة",
  noTrades: "لا توجد صفقات بعد. استورد ملفًا من منصتك لتشوف وين راحت أموالك.",
  importLink: "استيراد الصفقات",
  failed: "تعذّر تحميل التفاصيل. جرّب مرة ثانية.", retry: "إعادة المحاولة",
};

const tr: Text = {
  habitsTotal: "Alışkanlıkların toplam K/Z'si",
  otherRow: "Disiplinli işlemler",
  winRateRow: "Kazanma oranı (net)",
  daysRow: "İşlem günleri",
  total: "Toplam",
  openReview: "Bu dönemin değerlendirmesini aç",
  howFound: "Her alışkanlık nasıl bulunuyor",
  noTrades: "Henüz işlem yok. Paranın nereye gittiğini görmek için borsandan bir dosya içe aktar.",
  importLink: "İşlemleri içe aktar",
  failed: "Ayrıntılar yüklenemedi. Lütfen tekrar dene.", retry: "Tekrar dene",
};

const zh: Text = {
  habitsTotal: "习惯交易合计",
  otherRow: "守纪律的交易",
  winRateRow: "胜率（扣费后）",
  daysRow: "交易天数",
  total: "合计",
  openReview: "打开本月回顾",
  howFound: "每个习惯是如何识别的",
  noTrades: "还没有交易。导入交易所文件，看看你的钱去了哪里。",
  importLink: "导入交易",
  failed: "明细加载失败，请重试。", retry: "重试",
};

const ru: Text = {
  habitsTotal: "Итого по сделкам с привычками",
  otherRow: "Дисциплинированные сделки",
  winRateRow: "Доля прибыльных (после комиссий)",
  daysRow: "Торговые дни",
  total: "Итого",
  openReview: "Открыть обзор этого месяца",
  howFound: "Как определяется каждая привычка",
  noTrades: "Сделок пока нет. Импортируйте файл с биржи, чтобы увидеть, куда ушли деньги.",
  importLink: "Импорт сделок",
  failed: "Не удалось загрузить разбивку. Попробуйте ещё раз.", retry: "Повторить",
};

const es: Text = {
  habitsTotal: "Total de operaciones con hábitos",
  otherRow: "Operaciones disciplinadas",
  winRateRow: "Tasa de acierto (neta)",
  daysRow: "Días operados",
  total: "Total",
  openReview: "Abrir la revisión de este mes",
  howFound: "Cómo se detecta cada hábito",
  noTrades: "Aún no hay operaciones. Importa un archivo de tu exchange para ver a dónde fue tu dinero.",
  importLink: "Importar operaciones",
  failed: "No se pudo cargar el desglose. Inténtalo de nuevo.", retry: "Reintentar",
};

const ko: Text = {
  habitsTotal: "습관 거래 손익 합계",
  otherRow: "원칙을 지킨 거래",
  winRateRow: "승률 (순손익 기준)",
  daysRow: "거래일",
  total: "합계",
  openReview: "이달 복기 열기",
  howFound: "습관을 찾는 방법",
  noTrades: "아직 거래가 없습니다. 거래소 파일을 가져오면 돈이 어디로 갔는지 볼 수 있습니다.",
  importLink: "거래 가져오기",
  failed: "내역을 불러오지 못했습니다. 다시 시도하세요.",
  retry: "다시 시도",
};

const TEXT = { en, ar, tr, zh, ru, es, ko };
export type PnlKey = keyof Text;

export function usePnlText() {
  const { lang } = useI18n();
  const text = TEXT[lang as keyof typeof TEXT] ?? inWords(en);
  return (key: PnlKey, vars: Record<string, string | number> = {}) =>
    fill(text[key] ?? en[key], vars);
}
