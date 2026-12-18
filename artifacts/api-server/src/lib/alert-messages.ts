import { reviewPeriod, type PatternId, type ReviewClock, type ReviewTrade } from "./period-review.ts";

/**
 * When each phone alert is due, what it says, and the facts behind it. Kept free of the
 * database so it can be tested. The alerts only describe the trader's own history:
 * no market signals, no advice to buy or sell.
 */

export type AlertKind = "check_in" | "pattern" | "import";
export interface Slot { time: string | null; days: number }
export interface AlertPlan { checkIn: Slot; pattern: Slot; importReminder: Slot }
export type Lang = "en" | "ar" | "zh" | "ru" | "es";

/** Days are a bit mask: bit 0 = Sunday ... bit 6 = Saturday. */
export const EVERY_DAY = 0b1111111;
export const DEFAULT_PLAN: AlertPlan = {
  checkIn: { time: null, days: EVERY_DAY },
  pattern: { time: null, days: EVERY_DAY },
  importReminder: { time: null, days: 1 << 6 },
};
/** An alert still goes out this long after its time, in case the timer was asleep. */
export const LATE_MINUTES = 60;
/** Facts need at least this many days on each side. */
export const MIN_DAYS = 3;
export const MIN_WEEKDAY_DAYS = 4;

export function localNow(zone: string, now: Date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short",
  }).formatToParts(now).map(x => [x.type, x.value]));
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday),
    minutes: Number(p.hour) * 60 + Number(p.minute),
  };
}

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** Alerts whose time has come today in the trader's time zone. */
export function dueKinds(plan: AlertPlan, zone: string, now: Date): AlertKind[] {
  const { weekday, minutes } = localNow(zone, now);
  const slots: [AlertKind, Slot][] = [["check_in", plan.checkIn], ["pattern", plan.pattern], ["import", plan.importReminder]];
  return slots
    .filter(([, s]) => s.time && (s.days & (1 << weekday)) && minutes >= minutesOf(s.time) && minutes < minutesOf(s.time) + LATE_MINUTES)
    .map(([k]) => k);
}

// ── Facts ─────────────────────────────────────────────────────────────────────────────────────

export type PatternFact =
  | { kind: "weekday"; weekday: number; days: number; avgNet: number; otherAvgNet: number }
  | { kind: "behaviour"; id: PatternId; trades: number; net: number };

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/**
 * What to warn about this morning, from the last 90 days before today:
 * today's weekday when it is clearly the weakest, and the behaviour that cost most in the last 30 days.
 */
export type FactTrade = ReviewTrade & { fees: number; gross: number | null };

export function patternFacts(trades: FactTrade[], clock: ReviewClock, today: string, todayWeekday: number): PatternFact[] {
  const before = trades.filter(t => clock.day(t.openedAt) < today);
  const facts: PatternFact[] = [];

  const dayNet = new Map<string, number>();
  for (const t of before) if (t.net != null) dayNet.set(clock.day(t.openedAt), (dayNet.get(clock.day(t.openedAt)) ?? 0) + t.net);
  const byWeekday = new Map<number, number[]>();
  for (const [date, net] of dayNet) {
    const w = new Date(date + "T12:00:00Z").getUTCDay();
    byWeekday.set(w, [...(byWeekday.get(w) ?? []), net]);
  }
  const avg = (xs: number[]) => sum(xs) / xs.length;
  const ranked = [...byWeekday].filter(([, ns]) => ns.length >= MIN_WEEKDAY_DAYS).sort((a, b) => avg(a[1]) - avg(b[1]));
  const todays = byWeekday.get(todayWeekday);
  if (ranked.length >= 2 && ranked[0][0] === todayWeekday && todays && avg(todays) < 0) {
    const others = [...dayNet.values()].length - todays.length;
    facts.push({
      kind: "weekday", weekday: todayWeekday, days: todays.length, avgNet: avg(todays),
      otherAvgNet: others ? (sum([...dayNet.values()]) - sum(todays)) / others : 0,
    });
  }

  const cut = new Date(Date.parse(today + "T00:00:00Z") - 30 * 86_400_000).toISOString().slice(0, 10);
  const recent = before.filter(t => clock.day(t.openedAt) >= cut);
  const older = before.filter(t => clock.day(t.openedAt) < cut);
  if (recent.length) {
    const r = reviewPeriod({ period: recent, history: older, notes: [], clock });
    const p = r.patterns.find(x => x.id === r.costliest);
    if (p) facts.push({ kind: "behaviour", id: p.id, trades: p.trades, net: p.net });
  }
  return facts;
}

export interface Compared { key: string; days: number; avgNet: number; otherDays: number; otherAvgNet: number }

/** How days with this mood (or sleep) went, against the trader's other noted days. */
export function compareDays(days: { mood: string | null; sleep: string | null; net: number }[], field: "mood" | "sleep", key: string | null): Compared | null {
  if (!key) return null;
  const noted = days.filter(d => d[field] != null);
  const same = noted.filter(d => d[field] === key);
  const other = noted.filter(d => d[field] !== key);
  if (same.length < MIN_DAYS || other.length < MIN_DAYS) return null;
  return { key, days: same.length, avgNet: sum(same.map(d => d.net)) / same.length, otherDays: other.length, otherAvgNet: sum(other.map(d => d.net)) / other.length };
}

// ── Words ─────────────────────────────────────────────────────────────────────────────────────

const TEXT = {
  en: {
    checkInTitle: "Before you trade", checkInBody: "How do you feel right now? One tap, and see how days like this usually go for you.",
    patternTitle: "Your pattern for today",
    weekday: "{weekday} has been your weakest day lately: average day {avg} (days: {n}).",
    behaviour: "Last 30 days, \"{name}\" cost you {net}.",
    importTitle: "Time to update your trades", importBody: "Days since you last added trades: {n}. Import your latest file to keep your review accurate.",
    testTitle: "Alerts are on", testBody: "This is how TraderBoard alerts will look on this device.",
    quick_after_loss: "trading again soon after a loss", bigger_after_loss: "bigger trades after a loss", held_losers: "holding losers too long",
    busy_days: "unusually busy days", late_night: "late-night trades",
  },
  ar: {
    checkInTitle: "قبل أن تتداول", checkInBody: "كيف تشعر الآن؟ نقرة واحدة، وسترى كيف تسير عادةً الأيام المشابهة.",
    patternTitle: "نمطك اليوم",
    weekday: "يوم {weekday} هو أضعف أيامك مؤخرًا: متوسط اليوم {avg} (الأيام: {n}).",
    behaviour: "في آخر 30 يومًا، كلّفك «{name}» مبلغ {net}.",
    importTitle: "حان وقت تحديث صفقاتك", importBody: "أيام مرّت منذ آخر صفقات أضفتها: {n}. استورد أحدث ملف لتبقى مراجعتك دقيقة.",
    testTitle: "التنبيهات مفعّلة", testBody: "هكذا ستظهر تنبيهات TraderBoard على هذا الجهاز.",
    quick_after_loss: "العودة للتداول سريعًا بعد الخسارة", bigger_after_loss: "الصفقات الأكبر بعد الخسارة", held_losers: "إبقاء الصفقات الخاسرة طويلًا",
    busy_days: "الأيام المزدحمة على غير عادتك", late_night: "صفقات آخر الليل",
  },
  zh: {
    checkInTitle: "交易之前", checkInBody: "你现在感觉如何？点一下，看看类似的日子通常结果如何。",
    patternTitle: "今天的规律",
    weekday: "{weekday}是你最近表现最差的一天：日均 {avg}（天数：{n}）。",
    behaviour: "过去 30 天，“{name}”让你损失了 {net}。",
    importTitle: "该更新交易了", importBody: "距上次添加交易的天数：{n}。导入最新文件，让复盘保持准确。",
    testTitle: "提醒已开启", testBody: "TraderBoard 的提醒在这台设备上就是这样显示的。",
    quick_after_loss: "亏损后很快再次交易", bigger_after_loss: "亏损后加大仓位", held_losers: "亏损单拿得太久",
    busy_days: "交易异常频繁的日子", late_night: "深夜交易",
  },
  ru: {
    checkInTitle: "Перед торговлей", checkInBody: "Как вы себя чувствуете? Одно касание — и вы увидите, как обычно проходят такие дни.",
    patternTitle: "Ваша закономерность на сегодня",
    weekday: "{weekday} в последнее время ваш самый слабый день: в среднем {avg} за день (дней: {n}).",
    behaviour: "За последние 30 дней «{name}» обошлось вам в {net}.",
    importTitle: "Пора обновить сделки", importBody: "Дней с последнего добавления сделок: {n}. Импортируйте свежий файл, чтобы обзор оставался точным.",
    testTitle: "Уведомления включены", testBody: "Так уведомления TraderBoard будут выглядеть на этом устройстве.",
    quick_after_loss: "новая сделка сразу после убытка", bigger_after_loss: "более крупные сделки после убытка", held_losers: "долгое удержание убыточных сделок",
    busy_days: "необычно загруженные дни", late_night: "ночные сделки",
  },
  es: {
    checkInTitle: "Antes de operar", checkInBody: "¿Cómo te sientes ahora? Un toque y verás cómo suelen ir los días así.",
    patternTitle: "Tu patrón de hoy",
    weekday: "El {weekday} ha sido tu día más flojo últimamente: día medio {avg} (días: {n}).",
    behaviour: "En los últimos 30 días, \"{name}\" te costó {net}.",
    importTitle: "Hora de actualizar tus operaciones", importBody: "Días desde que añadiste operaciones: {n}. Importa tu último archivo para que tu revisión siga siendo exacta.",
    testTitle: "Alertas activadas", testBody: "Así se verán las alertas de TraderBoard en este dispositivo.",
    quick_after_loss: "volver a operar justo después de perder", bigger_after_loss: "operaciones más grandes después de perder", held_losers: "mantener demasiado las perdedoras",
    busy_days: "días con mucha más actividad", late_night: "operaciones de madrugada",
  },
} satisfies Record<Lang, Record<string, string>>;

export const asLang = (l: string | null | undefined): Lang => (l && l in TEXT ? (l as Lang) : "en");
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));
export const money = (n: number) => `${n < 0 ? "-" : n > 0 ? "+" : ""}$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
// Left-to-right marks keep "-$23.40" whole inside Arabic text on the phone.
const num = (lang: Lang, s: string) => (lang === "ar" ? `\u2066${s}\u2069` : s);
const weekdayName = (lang: Lang, w: number) =>
  new Intl.DateTimeFormat(`${lang}-u-nu-latn`, { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2023, 0, 1 + w)));

export interface AlertMessage { title: string; body: string; url: string; tag: string }

export function checkInMessage(lang: Lang): AlertMessage {
  const t = TEXT[lang];
  return { title: t.checkInTitle, body: t.checkInBody, url: "/check-in", tag: "check_in" };
}

export function patternMessage(lang: Lang, facts: PatternFact[]): AlertMessage | null {
  if (!facts.length) return null;
  const t = TEXT[lang];
  const lines = facts.map(f => f.kind === "weekday"
    ? fill(t.weekday, { weekday: weekdayName(lang, f.weekday), avg: num(lang, money(f.avgNet)), n: f.days })
    : fill(t.behaviour, { name: t[f.id], net: num(lang, money(f.net)) }));
  return { title: t.patternTitle, body: lines.join("\n"), url: "/review", tag: "pattern" };
}

/** Null when trades were added in the last day, or never: nothing to remind about. */
export function importMessage(lang: Lang, lastAdded: Date | null, now: Date): AlertMessage | null {
  if (!lastAdded) return null;
  const days = Math.floor((now.getTime() - lastAdded.getTime()) / 86_400_000);
  if (days < 1) return null;
  const t = TEXT[lang];
  return { title: t.importTitle, body: fill(t.importBody, { n: days }), url: "/import", tag: "import" };
}

export function testMessage(lang: Lang): AlertMessage {
  const t = TEXT[lang];
  return { title: t.testTitle, body: t.testBody, url: "/settings", tag: "test" };
}
