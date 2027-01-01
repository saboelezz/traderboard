import { useI18n } from "@/lib/i18n";
import { fill, inWords } from "./say";

/**
 * Text of the dashboard's money tiles (components/MoneyBoard.tsx). Habit names come from
 * review-text.ts, so the dashboard and the Review page use the same words.
 * Words in {braces} are filled in by the page.
 */
const en = {
  last30: "Last 30 days", week: "This week", lastWeek: "Last week", quarter: "This quarter", lastQuarter: "Last quarter", year: "This year", lastYear: "Last year", custom: "Custom dates", from: "From", to: "To", changePeriod: "Change this card's period", datesHint: "Each card has its own dates. Use the date button at the top of a card to change them.", reset: "Reset cards", sameBefore: "Same days of the previous period: {v}", showBy: "Show by", g_coin: "Coin", g_market: "Market", g_exchange: "Exchange", g_side: "Side", g_weekday: "Weekday", g_hours: "Time of day", g_day: "Day", long: "Long", short: "Short", manual: "Added by hand", byTitle: "Results by {by}",
  today: "Today", yesterday: "Yesterday", last7: "Last 7 days", month: "This month", lastMonth: "Last month",
  result: "Net P&L", trades: "Trades", winRate: "Win rate", fees: "Fees",
  habitCost: "Behavioral cost", habitGain: "Habit trades",
  before: "Previous period: {v}", sameDays: "Same days last month: {v}",
  more: "Show trades", less: "Hide trades",
  breakdown: "Breakdown: {period}",
  gross: "Gross P&L", feesPaid: "Fees paid", net: "Net P&L",
  stillOpen: "Still open, not counted yet: {n}",
  habitsTitle: "What your habits cost",
  habitsIntro: "Each finished trade is counted once, under the first habit it shows, so the lines add up to your result.",
  other: "Trades with none of these habits",
  tradesN: "Trades: {n}",
  headCost: "Trades with these habits came to {v} in this period.",
  headGain: "Trades with these habits made {v} in this period. One period is not proof: watch the next ones.",
  headNone: "None of your finished trades showed these habits in this period.",
  howFound: "How each habit is found",
  coins: "By coin", coin: "Coin", market: "Market", gross_col: "Before fees", net_col: "After fees", habits_col: "Of which habits",
  spot: "Spot", futures: "Futures", options: "Options",
  noTrades: "No finished trades in this period.",
  failed: "The dashboard could not be loaded. Please try again.", retry: "Try again",
};

type Text = typeof en;

const ar: Text = {
  last30: "آخر 30 يومًا", week: "هذا الأسبوع", lastWeek: "الأسبوع الماضي", quarter: "هذا الربع", lastQuarter: "الربع الماضي", year: "هذه السنة", lastYear: "السنة الماضية", custom: "تواريخ تختارها", from: "من", to: "إلى", changePeriod: "غيّر فترة هذه البطاقة", datesHint: "لكل بطاقة تواريخها. استخدم زر التاريخ أعلى البطاقة لتغييرها.", reset: "إرجاع البطاقات كما كانت", sameBefore: "الأيام نفسها من الفترة السابقة: {v}", showBy: "اعرض حسب", g_coin: "العملة", g_market: "السوق", g_exchange: "المنصة", g_side: "الاتجاه", g_weekday: "يوم الأسبوع", g_hours: "وقت اليوم", g_day: "اليوم", long: "لونق", short: "شورت", manual: "مضافة يدويًا", byTitle: "النتائج حسب {by}",
  today: "اليوم", yesterday: "أمس", last7: "آخر 7 أيام", month: "هذا الشهر", lastMonth: "الشهر الماضي",
  result: "صافي الربح", trades: "الصفقات", winRate: "نسبة النجاح", fees: "الرسوم",
  habitCost: "تكلفة العادات", habitGain: "صفقات العادات",
  before: "الفترة السابقة: {v}", sameDays: "الأيام نفسها من الشهر الماضي: {v}",
  more: "التفاصيل", less: "إخفاء التفاصيل",
  breakdown: "التفاصيل: {period}",
  gross: "النتيجة قبل الرسوم", feesPaid: "الرسوم المدفوعة", net: "صافي الربح",
  stillOpen: "صفقات ما زالت مفتوحة ولم تُحسب بعد: {n}",
  habitsTitle: "كم كلّفتك عاداتك",
  habitsIntro: "كل صفقة مغلقة تُحسب مرة واحدة، تحت أول عادة تظهر فيها، لذلك مجموع البنود يساوي نتيجتك.",
  other: "صفقات ما ظهرت فيها أي من هذه العادات",
  tradesN: "الصفقات: {n}",
  headCost: "بلغت نتيجة الصفقات التي ظهرت فيها هذه العادات {v} في هذه الفترة.",
  headGain: "الصفقات التي ظهرت فيها هذه العادات ربحت {v} في هذه الفترة. فترة واحدة لا تكفي للحكم، تابع الفترات القادمة.",
  headNone: "لم تظهر هذه العادات في أي من صفقاتك المغلقة في هذه الفترة.",
  howFound: "كيف نكتشف كل عادة",
  coins: "حسب العملة", coin: "العملة", market: "السوق", gross_col: "قبل الرسوم", net_col: "بعد الرسوم", habits_col: "منها بسبب العادات",
  spot: "فوري", futures: "عقود آجلة", options: "خيارات",
  noTrades: "لا توجد صفقات مغلقة في هذه الفترة.",
  failed: "تعذّر تحميل لوحة التحكم. جرّب مرة ثانية.", retry: "إعادة المحاولة",
};

const tr: Text = {
  last30: "Son 30 gün", week: "Bu hafta", lastWeek: "Geçen hafta", quarter: "Bu çeyrek", lastQuarter: "Geçen çeyrek", year: "Bu yıl", lastYear: "Geçen yıl", custom: "Özel tarihler", from: "Başlangıç", to: "Bitiş", changePeriod: "Bu kartın dönemini değiştir", datesHint: "Her kartın kendi tarihleri vardır. Değiştirmek için kartın üstündeki tarih düğmesini kullan.", reset: "Kartları sıfırla", sameBefore: "Önceki dönemin aynı günleri: {v}", showBy: "Şuna göre göster", g_coin: "Coin", g_market: "Piyasa", g_exchange: "Borsa", g_side: "Yön", g_weekday: "Haftanın günü", g_hours: "Günün saati", g_day: "Gün", long: "Long", short: "Short", manual: "Elle eklenen", byTitle: "Sonuçlar: {by}",
  today: "Bugün", yesterday: "Dün", last7: "Son 7 gün", month: "Bu ay", lastMonth: "Geçen ay",
  result: "Net K/Z", trades: "İşlemler", winRate: "Kazanma %", fees: "Ücretler",
  habitCost: "Davranış maliyeti", habitGain: "Alışkanlıklı işlemler",
  before: "Önceki dönem: {v}", sameDays: "Geçen ayın aynı günleri: {v}",
  more: "İşlemleri göster", less: "İşlemleri gizle",
  breakdown: "Ayrıntılar: {period}",
  gross: "Brüt K/Z", feesPaid: "Ödenen ücretler", net: "Net K/Z",
  stillOpen: "Hâlâ açık, henüz sayılmadı: {n}",
  habitsTitle: "Alışkanlıklarının maliyeti",
  habitsIntro: "Kapanan her işlem bir kez, gösterdiği ilk alışkanlığın altında sayılır; böylece satırların toplamı sonucunu verir.",
  other: "Bu alışkanlıkların hiçbirini göstermeyen işlemler",
  tradesN: "İşlem: {n}",
  headCost: "Bu alışkanlıkların görüldüğü işlemlerin bu dönemdeki sonucu {v}.",
  headGain: "Bu alışkanlıkların görüldüğü işlemler bu dönemde {v} kazandırdı. Tek dönem kanıt değildir: sonrakileri izle.",
  headNone: "Bu dönemde kapanan işlemlerinin hiçbirinde bu alışkanlıklar görülmedi.",
  howFound: "Her alışkanlık nasıl bulunuyor",
  coins: "Coine göre", coin: "Coin", market: "Piyasa", gross_col: "Ücretlerden önce", net_col: "Ücretlerden sonra", habits_col: "Bunun alışkanlıklardan geleni",
  spot: "Spot", futures: "Vadeli", options: "Opsiyon",
  noTrades: "Bu dönemde kapanan işlem yok.",
  failed: "Panel yüklenemedi. Lütfen tekrar dene.", retry: "Tekrar dene",
};

const zh: Text = {
  last30: "最近 30 天", week: "本周", lastWeek: "上周", quarter: "本季度", lastQuarter: "上季度", year: "今年", lastYear: "去年", custom: "自选日期", from: "从", to: "到", changePeriod: "更改此卡片的时间段", datesHint: "每张卡片都有自己的日期。点击卡片顶部的日期按钮即可更改。", reset: "重置卡片", sameBefore: "上一时段的相同天数：{v}", showBy: "查看方式", g_coin: "币种", g_market: "市场", g_exchange: "交易所", g_side: "方向", g_weekday: "星期", g_hours: "时段", g_day: "日期", long: "多", short: "空", manual: "手动添加", byTitle: "按{by}的结果",
  today: "今天", yesterday: "昨天", last7: "最近 7 天", month: "本月", lastMonth: "上月",
  result: "净损益", trades: "交易", winRate: "胜率", fees: "手续费",
  habitCost: "习惯的代价", habitGain: "习惯交易",
  before: "上一时期：{v}", sameDays: "上月同期：{v}",
  more: "明细", less: "收起明细",
  breakdown: "明细：{period}",
  gross: "毛损益", feesPaid: "已付手续费", net: "净损益",
  stillOpen: "仍未平仓、暂不计入：{n}",
  habitsTitle: "你的习惯花了多少钱",
  habitsIntro: "每笔已平仓交易只计一次，归入它出现的第一个习惯，所以各项相加等于你的结果。",
  other: "没有这些习惯的交易",
  tradesN: "交易：{n}",
  headCost: "本期出现这些习惯的交易结果为 {v}。",
  headGain: "本期带有这些习惯的交易赚了 {v}。一期不能说明问题，请继续观察。",
  headNone: "本期你的已平仓交易中没有出现这些习惯。",
  howFound: "每个习惯是如何识别的",
  coins: "按币种", coin: "币种", market: "市场", gross_col: "扣费前", net_col: "扣费后", habits_col: "其中习惯造成",
  spot: "现货", futures: "合约", options: "期权",
  noTrades: "本期没有已平仓交易。",
  failed: "仪表盘加载失败，请重试。", retry: "重试",
};

const ru: Text = {
  last30: "Последние 30 дней", week: "Эта неделя", lastWeek: "Прошлая неделя", quarter: "Этот квартал", lastQuarter: "Прошлый квартал", year: "Этот год", lastYear: "Прошлый год", custom: "Свои даты", from: "С", to: "По", changePeriod: "Изменить период карточки", datesHint: "У каждой карточки свои даты. Чтобы изменить их, нажмите кнопку даты вверху карточки.", reset: "Сбросить карточки", sameBefore: "Те же дни прошлого периода: {v}", showBy: "Показать по", g_coin: "Монета", g_market: "Рынок", g_exchange: "Биржа", g_side: "Сторона", g_weekday: "День недели", g_hours: "Время суток", g_day: "День", long: "Лонг", short: "Шорт", manual: "Добавлено вручную", byTitle: "Итоги: {by}",
  today: "Сегодня", yesterday: "Вчера", last7: "Последние 7 дней", month: "Этот месяц", lastMonth: "Прошлый месяц",
  result: "Чистая P&L", trades: "Сделки", winRate: "В плюсе", fees: "Комиссии",
  habitCost: "Цена привычек", habitGain: "Сделки с привычками",
  before: "Прошлый период: {v}", sameDays: "Те же дни прошлого месяца: {v}",
  more: "Подробно", less: "Скрыть",
  breakdown: "Подробно: {period}",
  gross: "Валовая P&L", feesPaid: "Уплачено комиссий", net: "Чистая P&L",
  stillOpen: "Ещё открыты и пока не учтены: {n}",
  habitsTitle: "Во что обошлись привычки",
  habitsIntro: "Каждая закрытая сделка считается один раз, под первой привычкой, которая в ней видна, поэтому строки складываются в ваш итог.",
  other: "Сделки без этих привычек",
  tradesN: "Сделки: {n}",
  headCost: "Сделки с этими привычками за этот период: {v}.",
  headGain: "Сделки с этими привычками принесли {v} за этот период. Одного периода мало для выводов: следите дальше.",
  headNone: "В закрытых сделках за этот период этих привычек не видно.",
  howFound: "Как определяется каждая привычка",
  coins: "По монетам", coin: "Монета", market: "Рынок", gross_col: "До комиссий", net_col: "После комиссий", habits_col: "Из них привычки",
  spot: "Спот", futures: "Фьючерсы", options: "Опционы",
  noTrades: "За этот период нет закрытых сделок.",
  failed: "Не удалось загрузить дашборд. Попробуйте ещё раз.", retry: "Повторить",
};

const es: Text = {
  last30: "Últimos 30 días", week: "Esta semana", lastWeek: "Semana pasada", quarter: "Este trimestre", lastQuarter: "Trimestre pasado", year: "Este año", lastYear: "Año pasado", custom: "Fechas propias", from: "Desde", to: "Hasta", changePeriod: "Cambiar el periodo de esta tarjeta", datesHint: "Cada tarjeta tiene sus propias fechas. Usa el botón de fecha arriba de la tarjeta para cambiarlas.", reset: "Restablecer tarjetas", sameBefore: "Mismos días del periodo anterior: {v}", showBy: "Ver por", g_coin: "Moneda", g_market: "Mercado", g_exchange: "Exchange", g_side: "Lado", g_weekday: "Día de la semana", g_hours: "Hora del día", g_day: "Día", long: "Largo", short: "Corto", manual: "Añadidas a mano", byTitle: "Resultados por {by}",
  today: "Hoy", yesterday: "Ayer", last7: "Últimos 7 días", month: "Este mes", lastMonth: "Mes pasado",
  result: "P&L neto", trades: "Operaciones", winRate: "Aciertos", fees: "Comisiones",
  habitCost: "Coste de los hábitos", habitGain: "Operaciones con hábitos",
  before: "Período anterior: {v}", sameDays: "Mismos días del mes pasado: {v}",
  more: "Desglose", less: "Ocultar desglose",
  breakdown: "Desglose: {period}",
  gross: "P&L bruto", feesPaid: "Comisiones pagadas", net: "P&L neto",
  stillOpen: "Aún abiertas, sin contar todavía: {n}",
  habitsTitle: "Lo que te costaron tus hábitos",
  habitsIntro: "Cada operación cerrada se cuenta una vez, en el primer hábito que muestra, así que las líneas suman tu resultado.",
  other: "Operaciones sin ninguno de estos hábitos",
  tradesN: "Operaciones: {n}",
  headCost: "Las operaciones con estos hábitos sumaron {v} en este periodo.",
  headGain: "Las operaciones con estos hábitos ganaron {v} en este periodo. Un periodo no es prueba: observa los siguientes.",
  headNone: "Ninguna de tus operaciones cerradas mostró estos hábitos en este periodo.",
  howFound: "Cómo se detecta cada hábito",
  coins: "Por moneda", coin: "Moneda", market: "Mercado", gross_col: "Antes de comisiones", net_col: "Tras comisiones", habits_col: "De ello, hábitos",
  spot: "Spot", futures: "Futuros", options: "Opciones",
  noTrades: "No hay operaciones cerradas en este periodo.",
  failed: "No se pudo cargar el panel. Inténtalo de nuevo.", retry: "Reintentar",
};

const ko: Text = {
  last30: "최근 30일",
  week: "이번 주",
  lastWeek: "지난주",
  quarter: "이번 분기",
  lastQuarter: "지난 분기",
  year: "올해",
  lastYear: "작년",
  custom: "날짜 선택",
  from: "시작",
  to: "끝",
  changePeriod: "이 카드의 기간 바꾸기",
  datesHint: "카드마다 기간이 따로 있습니다. 카드 위쪽의 날짜 버튼으로 바꾸세요.",
  reset: "카드 초기화",
  sameBefore: "이전 기간의 같은 일수: {v}",
  showBy: "보기 기준",
  g_coin: "코인",
  g_market: "시장",
  g_exchange: "거래소",
  g_side: "방향",
  g_weekday: "요일",
  g_hours: "시간대",
  g_day: "일",
  long: "롱",
  short: "숏",
  manual: "직접 추가",
  byTitle: "{by}별 결과",
  today: "오늘",
  yesterday: "어제",
  last7: "최근 7일",
  month: "이번 달",
  lastMonth: "지난달",
  result: "순손익",
  trades: "거래",
  winRate: "승률",
  fees: "수수료",
  habitCost: "습관의 대가",
  habitGain: "습관 거래",
  before: "이전 기간: {v}",
  sameDays: "지난달 같은 일수: {v}",
  more: "상세 보기",
  less: "상세 접기",
  breakdown: "상세 내역: {period}",
  gross: "총손익",
  feesPaid: "낸 수수료",
  net: "순손익",
  stillOpen: "보유 중, 아직 미포함: {n}건",
  habitsTitle: "습관 때문에 잃은 돈",
  habitsIntro: "종료된 거래는 처음 나타난 습관 아래에 한 번만 셉니다. 그래서 각 줄을 더하면 전체 결과가 됩니다.",
  other: "이런 습관이 없는 거래",
  tradesN: "거래: {n}건",
  headCost: "이 기간에 이런 습관이 나타난 거래의 결과: {v}.",
  headGain: "이 기간에 이런 습관이 나타난 거래의 결과: {v}. 한 기간만으로는 증거가 되지 않으니 다음 기간도 지켜보세요.",
  headNone: "이 기간의 종료 거래에서는 이런 습관이 나타나지 않았습니다.",
  howFound: "습관을 찾는 방법",
  coins: "코인별",
  coin: "코인",
  market: "시장",
  gross_col: "수수료 전",
  net_col: "수수료 후",
  habits_col: "그중 습관",
  spot: "현물",
  futures: "선물",
  options: "옵션",
  noTrades: "이 기간에는 종료된 거래가 없습니다.",
  failed: "대시보드를 불러오지 못했습니다. 다시 시도하세요.",
  retry: "다시 시도",
};

const TEXT = { en, ar, tr, zh, ru, es, ko };
export type BoardKey = keyof Text;

/** The raw text with its {braces}, for sentences whose blanks are page elements. */
export function useBoardTemplate() {
  const { lang } = useI18n();
  const text = TEXT[lang as keyof typeof TEXT] ?? inWords(en);
  return (key: BoardKey) => text[key] ?? en[key];
}

export function useBoardText() {
  const { lang } = useI18n();
  const text = TEXT[lang as keyof typeof TEXT] ?? inWords(en);
  return (key: BoardKey, vars: Record<string, string | number> = {}) =>
    fill(text[key] ?? en[key], vars);
}
