import { slots } from "./chart-build.ts";
import { naturalStep } from "./explore.ts";

export interface DayNet { date: string; net: number; finished: number }
export interface Span { from: string; to: string; net: number; finished: number; total: number }

/** The results of a period in steps that fit on one chart (days, weeks, months…), each with the total up to its end. It starts on the first day with a trade. */
export function spansOf(days: DayNet[], to: string): { step: ReturnType<typeof naturalStep>; spans: Span[] } {
  const traded = days.filter(d => d.finished > 0), from = traded[0]?.date;
  if (!from) return { step: "day", spans: [] };
  const end = to < traded[traded.length - 1].date ? traded[traded.length - 1].date : to, step = naturalStep(from, end);
  let total = 0, i = 0;
  const spans = slots(from, end, step).map(s => {
    let net = 0, finished = 0;
    for (; i < traded.length && traded[i].date <= s.to; i++) { net += traded[i].net; finished += traded[i].finished; }
    total += net;
    return { from: s.from, to: s.to, net, finished, total };
  });
  return { step, spans };
}
