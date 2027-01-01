import { useI18n } from "@/lib/i18n";
import { fill, inWords } from "./say";

/**
 * Text of the "Crypto buying habits" part of the Behaviour page (components/BehaviorEvidence.tsx).
 * Words in {braces} are filled in by the page. Counts are written as "Buys: 3", so no plural rules.
 */
const en = {
  title: "Crypto buying habits",
  intro: "Two habits research links to losing money in crypto. Each compares those buys with your other buys whose coin prices could be read. Shown for information, not scored.",
  chasing: "Buying right after a jump",
  chasingRule: "The coin had already risen 10% or more in the 24 hours before you bought.",
  lottery: "Buying lottery-like coins",
  lotteryRule: "The coin had jumped 20% or more in one day during the 30 days before you bought.",
  costs_you: "Costs you money", better: "Better than your other buys", inconclusive: "Unclear so far",
  insufficient_data: "Needs more buys", not_checked: "Not checked",
  buys: "Buys like this: {n}", result: "Their result after fees: {v}",
  avgVs: "Average per buy: {a} · your other buys: {b}",
  range: "Difference per buy: {d} (likely range {lo} to {hi})",
  need: "Needs at least {n} buys on each side. So far: {a} like this, {b} others.",
  notChecked: "Coin prices could not be read for your buys, so this could not be checked.",
  tip: "What may help: before buying a coin that just jumped, wait a day and decide by your own plan, not by the move.",
};

type Text = typeof en;

const ar: Text = {
  title: "عادات الشراء في العملات الرقمية",
  intro: "عادتان تربطهما الأبحاث بالخسارة في العملات الرقمية. كل واحدة تقارن تلك المشتريات بمشترياتك الأخرى التي أمكن قراءة أسعار عملاتها. تُعرض للاطلاع ولا تدخل في الدرجة.",
  chasing: "الشراء بعد قفزة مباشرةً",
  chasingRule: "كانت العملة قد ارتفعت 10% أو أكثر خلال الساعات الـ24 السابقة لشرائك.",
  lottery: "شراء عملات تشبه اليانصيب",
  lotteryRule: "كانت العملة قد قفزت 20% أو أكثر في يوم واحد خلال الأيام الـ30 السابقة لشرائك.",
  costs_you: "تكلّفك مالًا", better: "أفضل من مشترياتك الأخرى", inconclusive: "غير واضح بعد",
  insufficient_data: "تحتاج إلى مشتريات أكثر", not_checked: "لم تُفحص",
  buys: "مشتريات من هذا النوع: {n}", result: "نتيجتها بعد الرسوم: {v}",
  avgVs: "المتوسط لكل شراء: {a} · مشترياتك الأخرى: {b}",
  range: "الفرق لكل شراء: {d} (المدى المرجّح من {lo} إلى {hi})",
  need: "نحتاج [n|عملية شراء واحدة|عمليتي شراء|# عمليات شراء|# عملية شراء] على الأقل في كل جانب. حتى الآن: {a} من هذا النوع، و{b} غيرها.",
  notChecked: "تعذّرت قراءة أسعار العملات لمشترياتك، لذلك لم يمكن فحص هذا.",
  tip: "ما قد يساعد: قبل شراء عملة قفزت للتو، انتظر يومًا وقرّر حسب خطتك، لا حسب الحركة.",
};

const tr: Text = {
  title: "Kripto alım alışkanlıkları",
  intro: "Araştırmaların kriptoda para kaybıyla ilişkilendirdiği iki alışkanlık. Her biri bu alışları, coin fiyatı okunabilen diğer alışlarınla karşılaştırır. Bilgi amaçlıdır, puana dahil değildir.",
  chasing: "Sıçramanın hemen ardından almak",
  chasingRule: "Coin, sen almadan önceki 24 saatte zaten %10 veya daha fazla yükselmişti.",
  lottery: "Piyangoya benzeyen coinler almak",
  lotteryRule: "Coin, sen almadan önceki 30 gün içinde bir günde %20 veya daha fazla sıçramıştı.",
  costs_you: "Sana para kaybettiriyor", better: "Diğer alışlarından daha iyi", inconclusive: "Henüz net değil",
  insufficient_data: "Daha çok alış gerekiyor", not_checked: "Kontrol edilmedi",
  buys: "Böyle alışlar: {n}", result: "Ücretlerden sonraki sonuçları: {v}",
  avgVs: "Alış başına ortalama: {a} · diğer alışların: {b}",
  range: "Alış başına fark: {d} (olası aralık {lo} – {hi})",
  need: "Her iki tarafta en az {n} alış gerekir. Şu ana kadar: böyle {a}, diğer {b}.",
  notChecked: "Alışların için coin fiyatları okunamadı, bu yüzden kontrol edilemedi.",
  tip: "İşe yarayabilecek olan: yeni sıçramış bir coini almadan önce bir gün bekle ve harekete göre değil, kendi planına göre karar ver.",
};

const zh: Text = {
  title: "加密货币买入习惯",
  intro: "研究表明与加密货币亏损有关的两种习惯。每项都把这些买入与你其他能读取币价的买入作比较。仅供参考，不计入评分。",
  chasing: "刚暴涨就买入",
  chasingRule: "在你买入前 24 小时内，该币已上涨 10% 或更多。",
  lottery: "买入彩票型币",
  lotteryRule: "在你买入前 30 天内，该币曾有一天上涨 20% 或更多。",
  costs_you: "让你亏钱", better: "好于你的其他买入", inconclusive: "目前尚不明确",
  insufficient_data: "需要更多买入", not_checked: "未检查",
  buys: "此类买入：{n}", result: "扣除手续费后的结果：{v}",
  avgVs: "每笔买入平均：{a} · 你的其他买入：{b}",
  range: "每笔买入的差额：{d}（可能范围 {lo} 至 {hi}）",
  need: "每一边至少需要 {n} 笔买入。目前：此类 {a} 笔，其他 {b} 笔。",
  notChecked: "无法读取你买入的币价，因此无法检查。",
  tip: "可能有帮助的做法：买入刚暴涨的币之前，等一天，按自己的计划而不是行情来决定。",
};

const ru: Text = {
  title: "Привычки при покупке криптовалют",
  intro: "Две привычки, которые исследования связывают с убытками в крипте. Каждая сравнивает такие покупки с остальными вашими покупками, для которых удалось получить цены. Показано для сведения, в оценку не входит.",
  chasing: "Покупка сразу после скачка",
  chasingRule: "Монета уже выросла на 10% или больше за 24 часа до покупки.",
  lottery: "Покупка «лотерейных» монет",
  lotteryRule: "За 30 дней до покупки монета хотя бы раз выросла на 20% или больше за день.",
  costs_you: "Стоит вам денег", better: "Лучше остальных покупок", inconclusive: "Пока неясно",
  insufficient_data: "Нужно больше покупок", not_checked: "Не проверено",
  buys: "Таких покупок: {n}", result: "Их результат после комиссий: {v}",
  avgVs: "В среднем на покупку: {a} · остальные покупки: {b}",
  range: "Разница на покупку: {d} (вероятный диапазон от {lo} до {hi})",
  need: "Нужно не меньше [n|# покупки|# покупок|# покупок] с каждой стороны. Пока: таких {a}, остальных {b}.",
  notChecked: "Не удалось получить цены монет для ваших покупок, поэтому проверка невозможна.",
  tip: "Что может помочь: прежде чем купить монету после скачка, подождите день и решайте по своему плану, а не по движению цены.",
};

const es: Text = {
  title: "Hábitos de compra en cripto",
  intro: "Dos hábitos que la investigación relaciona con perder dinero en cripto. Cada uno compara esas compras con tus otras compras cuyos precios se pudieron leer. Solo informativo, no puntúa.",
  chasing: "Comprar justo tras un salto",
  chasingRule: "La moneda ya había subido un 10% o más en las 24 horas antes de tu compra.",
  lottery: "Comprar monedas lotería",
  lotteryRule: "La moneda había saltado un 20% o más en un solo día en los 30 días antes de tu compra.",
  costs_you: "Te cuesta dinero", better: "Mejor que tus otras compras", inconclusive: "Aún no está claro",
  insufficient_data: "Faltan compras", not_checked: "No revisado",
  buys: "Compras así: {n}", result: "Su resultado tras comisiones: {v}",
  avgVs: "Media por compra: {a} · tus otras compras: {b}",
  range: "Diferencia por compra: {d} (rango probable de {lo} a {hi})",
  need: "Se necesitan al menos [n|# compra|# compras] en cada lado. Por ahora: {a} así y {b} otras.",
  notChecked: "No se pudieron leer los precios de tus compras, así que no se pudo revisar.",
  tip: "Lo que puede ayudar: antes de comprar una moneda que acaba de saltar, espera un día y decide según tu plan, no según el movimiento.",
};

const ko: Text = {
  title: "암호화폐 매수 습관",
  intro: "연구에서 암호화폐 손실과 관련 있다고 밝힌 두 가지 습관입니다. 가격을 확인할 수 있었던 다른 매수와 비교합니다. 참고용이며 점수에 반영되지 않습니다.",
  chasing: "급등 직후 매수",
  chasingRule: "매수 전 24시간 동안 이미 10% 이상 오른 코인입니다.",
  lottery: "복권 같은 코인 매수",
  lotteryRule: "매수 전 30일 안에 하루 20% 이상 급등한 적이 있는 코인입니다.",
  costs_you: "손해를 봅니다",
  better: "다른 매수보다 좋음",
  inconclusive: "아직 불분명",
  insufficient_data: "매수가 더 필요함",
  not_checked: "확인하지 못함",
  buys: "이런 매수: {n}건",
  result: "수수료 차감 후 결과: {v}",
  avgVs: "매수당 평균: {a} · 다른 매수: {b}",
  range: "매수당 차이: {d} (예상 범위 {lo} ~ {hi})",
  need: "양쪽 모두 매수가 {n}건 이상 필요합니다. 현재: 이런 매수 {a}건, 그 외 {b}건.",
  notChecked: "매수한 코인의 가격을 읽지 못해 확인할 수 없었습니다.",
  tip: "도움이 될 수 있는 방법: 막 급등한 코인은 사기 전에 하루 기다리고, 움직임이 아니라 내 계획에 따라 결정하세요.",
};

const TEXT = { en, ar, tr, zh, ru, es, ko };
export type BuyHabitKey = keyof Text;

/** Returns a function that gives a text with its {braces} filled in. */
export function useBuyHabitText() {
  const { lang } = useI18n();
  const text = TEXT[lang as keyof typeof TEXT] ?? inWords(en);
  return (k: BuyHabitKey, vars: Record<string, string | number> = {}) =>
    fill(text[k], vars);
}
