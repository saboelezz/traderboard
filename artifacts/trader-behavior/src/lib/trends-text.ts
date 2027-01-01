import { useI18n } from "@/lib/i18n";
import { fill, inWords } from "./say";

/**
 * Text of the Trends page (pages/Trends.tsx). Words in {braces} are filled in by the page.
 */
const en = {
  question: "Are you getting better? Period by period, on the things that show emotional trading.",
  monthsN: "{n} months",
  verdict: "Comparing {m1} with {m2}: better on {n} of {total}.",
  verdictFew: "Trends need at least two periods with {n} or more finished trades.",
  better: "Better", worse: "Worse", same: "About the same",
  resultTitle: "Net P&L",
  resultLine: "Your result went from {a} in {m1} to {b} in {m2}.",
  habitsTitle: "What trades with habits made or lost",
  habitsLine: "Trades with habits: {a} in {m1}, {b} in {m2}.",
  habitsCostLine: "Habit cost went from {a} in {m1} to {b} in {m2}.",
  scoreTitle: "Behavior score",
  scoreLine: "Your behavior score went from {a} in {m1} to {b} in {m2}. 100 means no bias was found.",
  scoreNone: "No period had enough trades to score yet. Try longer periods; the Behavior page uses all of them.",
  sizeTitle: "Size after a loss",
  sizeLine: "After a loss, your trades were {a} times the size of your other trades in {m1}, and {b} times in {m2}. 1 means the same size.",
  sizeNone: "Not enough trades after a loss to compare yet.",
  table: "Period by period",
  month: "Period", result: "Result", habits: "Habit trades", score: "Score", size: "Size after loss", winRate: "Win rate", trades: "Trades", perDay: "Per day",
  soFar: "so far",
  note: "A trade belongs to the period it was opened in. A period with fewer than {n} finished trades is shown but not used for the comparison, since a few trades say little.",
  noTrades: "No trades yet. Import a file from your exchange to see your progress.",
  importLink: "Import trades",
  failed: "Trends could not be loaded. Please try again.", retry: "Try again",
};

type Text = typeof en;

const ar: Text = {
  question: "هل تتحسن؟ فترة بفترة، في الأمور التي تكشف التداول العاطفي.",
  monthsN: "[n|شهر واحد|شهران|# أشهر|# شهرًا]",
  verdict: "بين {m1} و{m2} تحسّنت في {n} من {total}.",
  verdictFew: "تحتاج الاتجاهات إلى فترتين على الأقل، في كل منهما [n|صفقة مغلقة|صفقتان مغلقتان|# صفقات مغلقة|# صفقة مغلقة] أو أكثر.",
  better: "أفضل", worse: "أسوأ", same: "تقريبًا كما هو",
  resultTitle: "النتيجة بعد الرسوم",
  resultLine: "تغيّرت نتيجتك من {a} في {m1} إلى {b} في {m2}.",
  habitsTitle: "ما ربحته أو خسرته صفقات العادات",
  habitsLine: "صفقات العادات: {a} في {m1}، و{b} في {m2}.",
  habitsCostLine: "تغيّرت تكلفة العادات من {a} في {m1} إلى {b} في {m2}.",
  scoreTitle: "درجة السلوك",
  scoreLine: "تغيّرت درجة سلوكك من {a} في {m1} إلى {b} في {m2}. 100 تعني عدم وجود انحياز.",
  scoreNone: "لا توجد بعد فترة فيها صفقات كافية لحساب الدرجة. جرّب فترات أطول، فصفحة السلوك تستخدمها كلها.",
  sizeTitle: "الحجم بعد الخسارة",
  sizeLine: "بعد الخسارة، كان حجم صفقاتك {a}× حجم صفقاتك الأخرى في {m1}، و{b}× في {m2}. الرقم 1 يعني الحجم نفسه.",
  sizeNone: "لا توجد بعد صفقات كافية بعد الخسائر للمقارنة.",
  table: "فترة بفترة",
  month: "الفترة", result: "النتيجة", habits: "صفقات العادات", score: "الدرجة", size: "الحجم بعد الخسارة", winRate: "نسبة النجاح", trades: "الصفقات", perDay: "في اليوم",
  soFar: "حتى الآن",
  note: "تُحسب الصفقة في الفترة التي فُتحت فيها. الفترة التي فيها أقل من [n|صفقة مغلقة|صفقتين مغلقتين|# صفقات مغلقة|# صفقة مغلقة] تظهر لكنها لا تدخل في المقارنة، لأن الصفقات القليلة لا تقول الكثير.",
  noTrades: "لا توجد صفقات بعد. استورد ملفًا من منصتك لتشوف تقدّمك.",
  importLink: "استيراد الصفقات",
  failed: "تعذّر تحميل الاتجاهات. جرّب مرة ثانية.", retry: "إعادة المحاولة",
};

const tr: Text = {
  question: "Gelişiyor musun? Duygusal işlemi gösteren konularda, dönem dönem.",
  monthsN: "{n} ay",
  verdict: "{m1} ile {m2} karşılaştırması: {total} konudan {n} tanesinde daha iyi.",
  verdictFew: "Eğilimler için her birinde {n} veya daha fazla kapanan işlem olan en az iki dönem gerekir.",
  better: "Daha iyi", worse: "Daha düşük", same: "Aşağı yukarı aynı",
  resultTitle: "Net K/Z",
  resultLine: "Sonucun: {m1} {a}, {m2} {b}.",
  habitsTitle: "Alışkanlık görülen işlemlerin kazandırdığı veya kaybettirdiği",
  habitsLine: "Alışkanlık görülen işlemler: {m1} {a}, {m2} {b}.",
  habitsCostLine: "Alışkanlıkların maliyeti: {m1} {a}, {m2} {b}.",
  scoreTitle: "Davranış puanı",
  scoreLine: "Davranış puanın: {m1} {a}, {m2} {b}. 100, yanlılık bulunmadığı anlamına gelir.",
  scoreNone: "Henüz hiçbir dönemde puan için yeterli işlem yok. Daha uzun dönemler dene; Davranış sayfası hepsini kullanır.",
  sizeTitle: "Zarardan sonraki büyüklük",
  sizeLine: "Zarardan sonra işlemlerin, diğer işlemlerinin büyüklüğüne göre: {m1} {a} kat, {m2} {b} kat. 1, aynı büyüklük demektir.",
  sizeNone: "Karşılaştırmak için zarardan sonra henüz yeterli işlem yok.",
  table: "Dönem dönem",
  month: "Dönem", result: "Sonuç", habits: "Alışkanlıklı işlemler", score: "Puan", size: "Zarardan sonra büyüklük", winRate: "Kazanma oranı", trades: "İşlemler", perDay: "Günlük",
  soFar: "şu ana kadar",
  note: "Bir işlem, açıldığı döneme aittir. {n} işlemden az kapanan işlemi olan bir dönem gösterilir ama karşılaştırmada kullanılmaz, çünkü birkaç işlem pek bir şey söylemez.",
  noTrades: "Henüz işlem yok. İlerlemeni görmek için borsandan bir dosya içe aktar.",
  importLink: "İşlemleri içe aktar",
  failed: "Eğilimler yüklenemedi. Lütfen tekrar dene.", retry: "Tekrar dene",
};

const zh: Text = {
  question: "你在进步吗？逐月查看那些反映情绪化交易的指标。",
  monthsN: "{n} 个月",
  verdict: "{m1} 与 {m2} 相比：{total} 项中有 {n} 项变好。",
  verdictFew: "趋势至少需要两个月，每月有 {n} 笔或以上已平仓交易。",
  better: "变好", worse: "变差", same: "基本持平",
  resultTitle: "扣费后结果",
  resultLine: "你的结果从 {m1} 的 {a} 变为 {m2} 的 {b}。",
  habitsTitle: "习惯交易的盈亏",
  habitsLine: "习惯交易：{m1} 为 {a}，{m2} 为 {b}。",
  habitsCostLine: "习惯的代价从 {m1} 的 {a} 变为 {m2} 的 {b}。",
  scoreTitle: "行为评分",
  scoreLine: "你的行为评分从 {m1} 的 {a} 变为 {m2} 的 {b}。100 表示未发现偏差。",
  scoreNone: "还没有哪个月的交易足够计算评分。评分需要的交易通常比一个月多；行为页面会使用全部交易。",
  sizeTitle: "亏损后的仓位",
  sizeLine: "亏损后，你的交易在 {m1} 是其他交易的 {a} 倍，在 {m2} 是 {b} 倍。1 表示相同大小。",
  sizeNone: "亏损后的交易还不够，无法比较。",
  table: "逐月",
  month: "月份", result: "结果", habits: "习惯交易", score: "评分", size: "亏损后仓位", winRate: "胜率", trades: "交易", perDay: "每天",
  soFar: "至今",
  note: "交易计入其开仓的月份。已平仓交易少于 {n} 笔的月份会显示，但不参与比较，因为交易太少说明不了什么。",
  noTrades: "还没有交易。导入交易所文件，查看你的进步。",
  importLink: "导入交易",
  failed: "趋势加载失败，请重试。", retry: "重试",
};

const ru: Text = {
  question: "Становитесь ли вы лучше? По месяцам, по тому, что выдаёт эмоциональную торговлю.",
  monthsN: "[n|# месяц|# месяца|# месяцев]",
  verdict: "Сравнение: {m1} и {m2}. Лучше по {n} из {total}.",
  verdictFew: "Для динамики нужно хотя бы два месяца, в каждом [n|# закрытая сделка|# закрытые сделки|# закрытых сделок] или больше.",
  better: "Лучше", worse: "Хуже", same: "Примерно так же",
  resultTitle: "Результат после комиссий",
  resultLine: "Ваш результат: {m1} — {a}, {m2} — {b}.",
  habitsTitle: "Что дали сделки с привычками",
  habitsLine: "Сделки с привычками: {m1} — {a}, {m2} — {b}.",
  habitsCostLine: "Цена привычек: {m1} — {a}, {m2} — {b}.",
  scoreTitle: "Оценка поведения",
  scoreLine: "Ваша оценка поведения: {m1} — {a}, {m2} — {b}. 100 — искажений не найдено.",
  scoreNone: "Пока ни в одном месяце не хватает сделок для оценки. Ей нужно больше сделок, чем обычно бывает за месяц; страница «Поведение» использует все.",
  sizeTitle: "Размер после убытка",
  sizeLine: "Размер сделок после убытка по сравнению с остальными: {m1} — {a}×, {m2} — {b}×. 1 — тот же размер.",
  sizeNone: "Пока мало сделок после убытков для сравнения.",
  table: "По месяцам",
  month: "Месяц", result: "Результат", habits: "Сделки с привычками", score: "Оценка", size: "Размер после убытка", winRate: "Доля прибыльных", trades: "Сделки", perDay: "В день",
  soFar: "пока",
  note: "Сделка относится к месяцу, в котором открыта. Месяц, где меньше [n|# закрытой сделки|# закрытых сделок|# закрытых сделок], показан, но не участвует в сравнении: по нескольким сделкам мало что видно.",
  noTrades: "Сделок пока нет. Импортируйте файл с биржи, чтобы увидеть свой прогресс.",
  importLink: "Импорт сделок",
  failed: "Не удалось загрузить динамику. Попробуйте ещё раз.", retry: "Повторить",
};

const es: Text = {
  question: "¿Estás mejorando? Mes a mes, en lo que delata el trading emocional.",
  monthsN: "[n|# mes|# meses]",
  verdict: "Comparando {m1} con {m2}: mejor en {n} de {total}.",
  verdictFew: "Las tendencias necesitan al menos dos meses con [n|# operación cerrada|# operaciones cerradas] o más.",
  better: "Mejor", worse: "Peor", same: "Más o menos igual",
  resultTitle: "Resultado tras comisiones",
  resultLine: "Tu resultado pasó de {a} en {m1} a {b} en {m2}.",
  habitsTitle: "Lo que ganaron o perdieron las operaciones con hábitos",
  habitsLine: "Operaciones con hábitos: {a} en {m1}, {b} en {m2}.",
  habitsCostLine: "El coste de los hábitos pasó de {a} en {m1} a {b} en {m2}.",
  scoreTitle: "Puntuación de conducta",
  scoreLine: "Tu puntuación de conducta pasó de {a} en {m1} a {b} en {m2}. 100 significa que no se encontró sesgo.",
  scoreNone: "Ningún mes tiene aún operaciones suficientes para puntuar. La puntuación necesita más operaciones de las que suele tener un mes; la página de Conducta usa todas.",
  sizeTitle: "Tamaño tras una pérdida",
  sizeLine: "Tras una pérdida, tus operaciones fueron {a} veces el tamaño de las demás en {m1}, y {b} veces en {m2}. 1 significa el mismo tamaño.",
  sizeNone: "Aún no hay suficientes operaciones tras pérdidas para comparar.",
  table: "Mes a mes",
  month: "Mes", result: "Resultado", habits: "Con hábitos", score: "Puntuación", size: "Tamaño tras pérdida", winRate: "Acierto", trades: "Operaciones", perDay: "Por día",
  soFar: "hasta hoy",
  note: "Una operación pertenece al mes en que se abrió. Un mes con menos de [n|# operación cerrada|# operaciones cerradas] se muestra pero no entra en la comparación, porque pocas operaciones dicen poco.",
  noTrades: "Aún no hay operaciones. Importa un archivo de tu exchange para ver tu progreso.",
  importLink: "Importar operaciones",
  failed: "No se pudieron cargar las tendencias. Inténtalo de nuevo.", retry: "Reintentar",
};

const ko: Text = {
  question: "나아지고 있나요? 감정적인 거래를 보여주는 지표를 월별로 봅니다.",
  monthsN: "{n}개월",
  verdict: "{m1}과 {m2} 비교: {total}개 중 {n}개가 좋아졌습니다.",
  verdictFew: "추세를 보려면 종료 거래가 {n}건 이상인 달이 두 달 이상 필요합니다.",
  better: "좋아짐",
  worse: "나빠짐",
  same: "비슷함",
  resultTitle: "순손익",
  resultLine: "결과가 {m1} {a}에서 {m2} {b}(으)로 바뀌었습니다.",
  habitsTitle: "습관이 나타난 거래의 손익",
  habitsLine: "습관이 나타난 거래: {m1} {a}, {m2} {b}.",
  habitsCostLine: "습관의 대가: {m1} {a}, {m2} {b}.",
  scoreTitle: "행동 점수",
  scoreLine: "행동 점수가 {m1} {a}점에서 {m2} {b}점으로 바뀌었습니다. 100점은 편향이 발견되지 않았다는 뜻입니다.",
  scoreNone: "아직 점수를 낼 만큼 거래가 많은 달이 없습니다. 점수에는 한 달 거래보다 많은 거래가 필요한 경우가 많습니다. 행동 페이지는 전체 거래를 사용합니다.",
  sizeTitle: "손실 후 크기",
  sizeLine: "손실 후 거래 크기는 다른 거래의 {m1} {a}배, {m2} {b}배였습니다. 1은 같은 크기라는 뜻입니다.",
  sizeNone: "비교하기에는 손실 후 거래가 아직 부족합니다.",
  table: "월별",
  month: "월",
  result: "결과",
  habits: "습관 거래",
  score: "점수",
  size: "손실 후 크기",
  winRate: "승률",
  trades: "거래",
  perDay: "하루당",
  soFar: "현재까지",
  note: "거래는 시작한 달에 속합니다. 종료 거래가 {n}건 미만인 달은 표시하지만 비교에는 쓰지 않습니다. 거래가 적으면 알 수 있는 것이 적기 때문입니다.",
  noTrades: "아직 거래가 없습니다. 거래소 파일을 가져오면 변화를 볼 수 있습니다.",
  importLink: "거래 가져오기",
  failed: "추세를 불러오지 못했습니다. 다시 시도하세요.",
  retry: "다시 시도",
};

const TEXT = { en, ar, tr, zh, ru, es, ko };
export type TrendsKey = keyof Text;

export function useTrendsTemplate() {
  const { lang } = useI18n();
  const text = TEXT[lang as keyof typeof TEXT] ?? inWords(en);
  return (key: TrendsKey) => text[key] ?? en[key];
}

export function useTrendsText() {
  const { lang } = useI18n();
  const text = TEXT[lang as keyof typeof TEXT] ?? inWords(en);
  return (key: TrendsKey, vars: Record<string, string | number> = {}) =>
    fill(text[key] ?? en[key], vars);
}
