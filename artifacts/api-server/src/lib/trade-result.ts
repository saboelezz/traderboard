/**
 * One rule for every page: profit, win rate and trade counts use finished trades only,
 * and a trade wins when it made money after fees.
 */
interface Result { isOpen: boolean; realizedPnl: number | null; fees: number }

export const isSettled = (t: Result): boolean => !t.isOpen && t.realizedPnl != null;
export const netPnl = (t: Result): number => (t.realizedPnl ?? 0) - t.fees;
