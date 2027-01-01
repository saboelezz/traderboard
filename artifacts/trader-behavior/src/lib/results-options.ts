import { BOXES, type Box, type Kind } from "@/lib/calendar-days";
import { oneOf, someOf, useKept } from "@/lib/use-kept";

/** What the calendar and the statements show: changed on the pages themselves and in Settings, and kept on this device. */
export const useCalendarBox = () => useKept<Box>("tb_calendar_box", "pnl:net", oneOf(BOXES));

/** What a statement can do without. `rows` are the lines that leave with it, `on` the only statement that has it. */
export const EXTRAS: { key: string; name: string; about: string; rows?: string[]; on?: Kind }[] = [
  { key: "heat", name: "Heat colors", about: "One color is money made, the other is money lost or paid. The stronger the color, the bigger the amount against the other periods in the same row." },
  { key: "change", name: "Change from the period before", about: "A small arrow and percentage under the main lines, between two whole periods." },
  { key: "trades", name: "Trades and trading days", about: "The first lines of Profit & Loss, with your open trades.", rows: ["trades", "days", "open"], on: "pnl" },
  { key: "running", name: "Cumulative lines", about: "Each period added to the ones before it.", rows: ["running", "afterRunning"] },
  { key: "expenses", name: "Operating expenses", about: "Your own costs at the end, and what is left after them.", rows: ["exp", "after", "afterRunning"] },
  { key: "inside", name: "Moves inside your accounts", about: "Coins bought and sold and money moved to and from futures, at the end of Cash Flow.", rows: ["inside"], on: "cash" },
];
const noHeat = () => { try { return localStorage.getItem("tb_pnl_heat") === "off" ? ["heat"] : []; } catch { return []; } };
export function useStatementOptions() {
  const [off, setOff] = useKept<string[]>("tb_statement_off", noHeat(), someOf);
  return { on: (key: string) => !off.includes(key), set: (key: string, on: boolean) => setOff(l => (on ? l.filter(k => k !== key) : [...l, key])), hidden: EXTRAS.flatMap(e => (off.includes(e.key) ? e.rows ?? [] : [])) };
}

/** The statement the menu opens: the one that was open last. */
export const STATEMENTS = ["/income", "/cash-flow"] as const;
export type Statement = (typeof STATEMENTS)[number];
const LAST = "tb_statement_last";
export const lastStatement = (): Statement => { try { return STATEMENTS.find(s => s === localStorage.getItem(LAST)) ?? "/income"; } catch { return "/income"; } };
export const keepStatement = (s: Statement): void => { try { localStorage.setItem(LAST, s); } catch { /* private mode */ } };
