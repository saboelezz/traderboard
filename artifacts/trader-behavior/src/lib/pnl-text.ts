import { useI18n } from "@/lib/i18n";
import { fill } from "./say";

/**
 * Text of the P&L Breakdown page (pages/PnlBreakdown.tsx). Habit names come from
 * review-text.ts, so this page, the dashboard and the Review page use the same words.
 * Words in {braces} are filled in by the page.
 */
const en = {
  question: "What you made, what it cost and what drove the result.",
  monthsN: "{n} months",
  summary: "Over these {n} months, winning trades made {win}, losing trades lost {loss} and fees cost {fees}. Net P&L: {net}.",
  feeShare: "Fees equal {p} of gross profit on winning trades.",
  habitCost: "Behavioral cost: {v} across {n} trades. Largest driver: {habit}, {hv}.",
  habitGain: "Trades with your habits made {v} ({n} trades) in this time. That is not proof yet: keep watching.",
  habitNone: "None of your finished trades showed the habits we look for.",
  secMoney: "Profit and loss",
  winRow: "Gross profit (winning trades)",
  lossRow: "Gross loss (losing trades)",
  grossRow: "Gross P&L",
  feesTotal: "Total fees",
  netRow: "Net P&L",
  secHabits: "P&L by behavior",
  habitsTotal: "Total behavioral P&L",
  otherRow: "Disciplined trades",
  secTrading: "Activity",
  finishedRow: "Closed trades",
  winRateRow: "Win rate (net)",
  daysRow: "Trading days",
  openRow: "Open positions (not included)",
  total: "Total",
  soFar: "so far",
  openReview: "Open the review of this period",
  noteBefore: "Gross P&L is the result of price moves before costs. Every line opens into its coins; spot and futures of a coin are added together.",
  noteHabits: "Each finished trade is counted once, under the first habit it shows, so the habit lines and the last line add up to your result. A trade belongs to the period it was opened in.",
  howFound: "How each habit is found",


  noTrades: "No trades yet. Import a file from your exchange to see where your money went.",
  importLink: "Import trades",
  failed: "The breakdown could not be loaded. Please try again.", retry: "Try again",
};

type Text = typeof en;

const ar: Text = {
  question: "كم ربحت، وكم كلّفك ذلك، ووش صنع النتيجة.",
  monthsN: "[n|شهر واحد|شهران|# أشهر|# شهرًا]",
  summary: "خلال [n|شهر واحد|شهرين|# أشهر|# شهرًا]، ربحت الصفقات الرابحة {win}، وخسرت الصفقات الخاسرة {loss}، وأخذت الرسوم {fees}. صافي الربح: {net}.",
  feeShare: "أخذت الرسوم {p} مما ربحته صفقاتك الرابحة.",
  habitCost: "كلّفتك الصفقات التي ظهرت فيها عاداتك {v} ([n|صفقة واحدة|صفقتان|# صفقات|# صفقة]). أكبرها: {habit}، {hv}.",
  habitGain: "ربحت الصفقات التي ظهرت فيها عاداتك {v} ([n|صفقة واحدة|صفقتان|# صفقات|# صفقة]) في هذه المدة. لا يكفي هذا للحكم بعد، تابع.",
  habitNone: "لم تظهر العادات التي نبحث عنها في أي من صفقاتك المغلقة.",
  secMoney: "الأرباح والخسائر",
  winRow: "إجمالي الربح (الصفقات الرابحة)",
  lossRow: "إجمالي الخسارة (الصفقات الخاسرة)",
  grossRow: "النتيجة قبل الرسوم",
  feesTotal: "مجموع الرسوم",
  netRow: "صافي الربح",
  secHabits: "النتيجة حسب السلوك",
  habitsTotal: "مجموع صفقات العادات",
  otherRow: "صفقات منضبطة",
  secTrading: "النشاط",
  finishedRow: "الصفقات المغلقة",
  winRateRow: "نسبة النجاح (بعد الرسوم)",
  daysRow: "أيام التداول",
  openRow: "صفقات مفتوحة (غير محسوبة)",
  total: "المجموع",
  soFar: "حتى الآن",
  openReview: "افتح مراجعة هذه الفترة",
  noteBefore: "«النتيجة قبل الرسوم» هي ما ربحته أو خسرته من حركة السعر. كل سطر يُفتح على عملاته، ويُجمع الفوري والعقود الآجلة للعملة معًا.",
  noteHabits: "كل صفقة مغلقة تُحسب مرة واحدة، تحت أول عادة تظهر فيها، لذلك مجموع بنود العادات والبند الأخير يساوي نتيجتك. تُحسب الصفقة في الفترة التي فُتحت فيها.",
  howFound: "كيف نكتشف كل عادة",


  noTrades: "لا توجد صفقات بعد. استورد ملفًا من منصتك لتشوف وين راحت أموالك.",
  importLink: "استيراد الصفقات",
  failed: "تعذّر تحميل التفاصيل. جرّب مرة ثانية.", retry: "إعادة المحاولة",
};

const tr: Text = {
  question: "Ne kazandın, neye mal oldu ve sonucu ne belirledi.",
  monthsN: "{n} ay",
  summary: "Bu {n} ayda kârlı işlemler {win} kazandırdı, zarar eden işlemler {loss} kaybettirdi ve ücretler {fees} tuttu. Net K/Z: {net}.",
  feeShare: "Ücretler, kârlı işlemlerin brüt kârının {p} kadarı.",
  habitCost: "Davranışın maliyeti: {n} işlemde {v}. En büyük etken: {habit}, {hv}.",
  habitGain: "Bu sürede alışkanlıklarının görüldüğü işlemler {v} kazandırdı ({n} işlem). Bu henüz kanıt değil: izlemeye devam et.",
  habitNone: "Kapanan işlemlerinin hiçbirinde aradığımız alışkanlıklar görülmedi.",
  secMoney: "Kâr ve zarar",
  winRow: "Brüt kâr (kârlı işlemler)",
  lossRow: "Brüt zarar (zarar eden işlemler)",
  grossRow: "Brüt K/Z",
  feesTotal: "Toplam ücret",
  netRow: "Net K/Z",
  secHabits: "Davranışa göre K/Z",
  habitsTotal: "Alışkanlıkların toplam K/Z'si",
  otherRow: "Disiplinli işlemler",
  secTrading: "Hareketlilik",
  finishedRow: "Kapanan işlemler",
  winRateRow: "Kazanma oranı (net)",
  daysRow: "İşlem günleri",
  openRow: "Açık pozisyonlar (dahil değil)",
  total: "Toplam",
  soFar: "şu ana kadar",
  openReview: "Bu dönemin değerlendirmesini aç",
  noteBefore: "Brüt K/Z, maliyetlerden önce fiyat hareketlerinin sonucudur. Her satır kendi coinlerine açılır; bir coinin spot ve vadeli işlemleri birlikte toplanır.",
  noteHabits: "Kapanan her işlem bir kez, gösterdiği ilk alışkanlığın altında sayılır; böylece alışkanlık satırları ile son satırın toplamı sonucunu verir. Bir işlem, açıldığı döneme aittir.",
  howFound: "Her alışkanlık nasıl bulunuyor",


  noTrades: "Henüz işlem yok. Paranın nereye gittiğini görmek için borsandan bir dosya içe aktar.",
  importLink: "İşlemleri içe aktar",
  failed: "Ayrıntılar yüklenemedi. Lütfen tekrar dene.", retry: "Tekrar dene",
};

const zh: Text = {
  question: "每月损益：收入、成本，以及影响结果的原因。",
  monthsN: "{n} 个月",
  summary: "在这 {n} 个月里，盈利交易赚了 {win}，亏损交易亏了 {loss}，手续费拿走了 {fees}。你的结果：{net}。",
  feeShare: "手续费拿走了盈利交易所赚的 {p}。",
  habitCost: "带有你的习惯的交易让你损失了 {v}（{n} 笔）。最大的一项：{habit}，{hv}。",
  habitGain: "带有你的习惯的交易在这几个月赚了 {v}（{n} 笔）。几个月不能说明问题，请继续观察。",
  habitNone: "你的已平仓交易中没有出现我们关注的习惯。",
  secMoney: "盈亏",
  winRow: "总盈利（盈利交易）",
  lossRow: "总亏损（亏损交易）",
  grossRow: "毛损益",
  feesTotal: "手续费合计",
  netRow: "净损益",
  secHabits: "按行为划分的损益",
  habitsTotal: "习惯交易合计",
  otherRow: "守纪律的交易",
  secTrading: "活动",
  finishedRow: "已平仓交易",
  winRateRow: "胜率（扣费后）",
  daysRow: "交易天数",
  openRow: "未平仓（未计入）",
  total: "合计",
  soFar: "至今",
  openReview: "打开本月回顾",
  noteBefore: "毛损益是扣除成本前价格变动带来的结果。每一行都可展开查看各个币种；同一币种的现货与合约合并计算。",
  noteHabits: "每笔已平仓交易只计一次，归入它出现的第一个习惯，所以习惯各项与最后一项相加等于你的结果。交易计入其开仓的月份。",
  howFound: "每个习惯是如何识别的",


  noTrades: "还没有交易。导入交易所文件，看看你的钱去了哪里。",
  importLink: "导入交易",
  failed: "明细加载失败，请重试。", retry: "重试",
};

const ru: Text = {
  question: "P&L по месяцам: доходы, расходы и что определило результат.",
  monthsN: "[n|# месяц|# месяца|# месяцев]",
  summary: "За эти {n} мес. прибыльные сделки принесли {win}, убыточные потеряли {loss}, комиссии забрали {fees}. Ваш результат: {net}.",
  feeShare: "Комиссии забрали {p} от того, что принесли прибыльные сделки.",
  habitCost: "Сделки с вашими привычками стоили вам {v} ([n|# сделка|# сделки|# сделок]). Больше всего: {habit}, {hv}.",
  habitGain: "Сделки с вашими привычками принесли {v} ([n|# сделка|# сделки|# сделок]) за эти месяцы. Несколько месяцев — не доказательство: наблюдайте дальше.",
  habitNone: "Ни в одной закрытой сделке не было привычек, которые мы ищем.",
  secMoney: "Прибыль и убытки",
  winRow: "Валовая прибыль (прибыльные сделки)",
  lossRow: "Валовый убыток (убыточные сделки)",
  grossRow: "Валовая P&L",
  feesTotal: "Все комиссии",
  netRow: "Чистая P&L",
  secHabits: "P&L по поведению",
  habitsTotal: "Итого по сделкам с привычками",
  otherRow: "Дисциплинированные сделки",
  secTrading: "Активность",
  finishedRow: "Закрытые сделки",
  winRateRow: "Доля прибыльных (после комиссий)",
  daysRow: "Торговые дни",
  openRow: "Открытые позиции (не учтены)",
  total: "Итого",
  soFar: "пока",
  openReview: "Открыть обзор этого месяца",
  noteBefore: "Валовая P&L — результат движения цены до расходов. Каждая строка раскрывается по монетам; спот и фьючерсы одной монеты сложены вместе.",
  noteHabits: "Каждая закрытая сделка учитывается один раз, под первой привычкой, которая в ней видна, поэтому строки привычек и последняя строка в сумме дают ваш результат. Сделка относится к месяцу, в котором открыта.",
  howFound: "Как определяется каждая привычка",


  noTrades: "Сделок пока нет. Импортируйте файл с биржи, чтобы увидеть, куда ушли деньги.",
  importLink: "Импорт сделок",
  failed: "Не удалось загрузить разбивку. Попробуйте ещё раз.", retry: "Повторить",
};

const es: Text = {
  question: "P&L mensual: ingresos, costes y qué determinó el resultado.",
  monthsN: "[n|# mes|# meses]",
  summary: "En estos {n} meses, las operaciones ganadoras dieron {win}, las perdedoras perdieron {loss} y las comisiones se llevaron {fees}. Tu resultado: {net}.",
  feeShare: "Las comisiones se llevaron {p} de lo que ganaron tus operaciones ganadoras.",
  habitCost: "Las operaciones con tus hábitos te costaron {v} ([n|# operación|# operaciones]). La mayor: {habit}, {hv}.",
  habitGain: "Las operaciones con tus hábitos ganaron {v} ([n|# operación|# operaciones]) en estos meses. Unos meses no son prueba: sigue observando.",
  habitNone: "Ninguna de tus operaciones cerradas mostró los hábitos que buscamos.",
  secMoney: "Ganancias y pérdidas",
  winRow: "Ganancia bruta (operaciones ganadoras)",
  lossRow: "Pérdida bruta (operaciones perdedoras)",
  grossRow: "P&L bruto",
  feesTotal: "Todas las comisiones",
  netRow: "P&L neto",
  secHabits: "P&L por conducta",
  habitsTotal: "Total de operaciones con hábitos",
  otherRow: "Operaciones disciplinadas",
  secTrading: "Actividad",
  finishedRow: "Operaciones cerradas",
  winRateRow: "Tasa de acierto (neta)",
  daysRow: "Días operados",
  openRow: "Posiciones abiertas (no incluidas)",
  total: "Total",
  soFar: "hasta hoy",
  openReview: "Abrir la revisión de este mes",
  noteBefore: "El P&L bruto es el resultado del movimiento del precio antes de costes. Cada línea se abre en sus monedas; el spot y los futuros de una moneda van sumados.",
  noteHabits: "Cada operación cerrada se cuenta una vez, bajo el primer hábito que muestra, así que las líneas de hábitos y la última suman tu resultado. Una operación pertenece al mes en que se abrió.",
  howFound: "Cómo se detecta cada hábito",


  noTrades: "Aún no hay operaciones. Importa un archivo de tu exchange para ver a dónde fue tu dinero.",
  importLink: "Importar operaciones",
  failed: "No se pudo cargar el desglose. Inténtalo de nuevo.", retry: "Reintentar",
};

const ko: Text = {
  question: "월별 손익: 수입, 비용, 그리고 결과를 만든 요인.",
  monthsN: "{n}개월",
  summary: "지난 {n}개월 동안 수익 거래 {win}, 손실 거래 {loss}, 수수료 {fees}. 순손익: {net}.",
  feeShare: "수수료는 수익 거래 총수익의 {p}입니다.",
  habitCost: "습관의 대가: {v}, 거래 {n}건. 가장 큰 원인: {habit}, {hv}.",
  habitGain: "이 기간에 습관이 나타난 거래의 결과: {v} ({n}건). 몇 달만으로는 증거가 되지 않으니 계속 지켜보세요.",
  habitNone: "종료된 거래에서 확인하는 습관이 나타나지 않았습니다.",
  secMoney: "손익",
  winRow: "총수익 (수익 거래)",
  lossRow: "총손실 (손실 거래)",
  grossRow: "총손익",
  feesTotal: "수수료 합계",
  netRow: "순손익",
  secHabits: "행동별 손익",
  habitsTotal: "습관 거래 손익 합계",
  otherRow: "원칙을 지킨 거래",
  secTrading: "활동",
  finishedRow: "종료된 거래",
  winRateRow: "승률 (순손익 기준)",
  daysRow: "거래일",
  openRow: "보유 중 (미포함)",
  total: "합계",
  soFar: "현재까지",
  openReview: "이달 복기 열기",
  noteBefore: "총손익은 비용을 빼기 전 가격 변동의 결과입니다. 각 줄을 펼치면 코인별로 볼 수 있으며, 한 코인의 현물과 선물은 합산됩니다.",
  noteHabits: "종료된 거래는 처음 나타난 습관 아래에 한 번만 셉니다. 그래서 습관 줄과 마지막 줄을 더하면 전체 결과가 됩니다. 거래는 시작한 달에 속합니다.",
  howFound: "습관을 찾는 방법",




  noTrades: "아직 거래가 없습니다. 거래소 파일을 가져오면 돈이 어디로 갔는지 볼 수 있습니다.",
  importLink: "거래 가져오기",
  failed: "내역을 불러오지 못했습니다. 다시 시도하세요.",
  retry: "다시 시도",
};

const TEXT = { en, ar, tr, zh, ru, es, ko };
export type PnlKey = keyof Text;

/** The raw text with its {braces}, for sentences whose blanks are page elements. */
export function usePnlTemplate() {
  const { lang } = useI18n();
  const text = TEXT[lang] ?? en;
  return (key: PnlKey) => text[key] ?? en[key];
}

export function usePnlText() {
  const { lang } = useI18n();
  const text = TEXT[lang] ?? en;
  return (key: PnlKey, vars: Record<string, string | number> = {}) =>
    fill(text[key] ?? en[key], vars);
}
