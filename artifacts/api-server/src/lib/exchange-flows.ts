import { DOLLAR_COINS, dollarPrices } from "./dollar-price.ts";
import { readSymbol } from "./trade-file.ts";
import type { Funding, Move } from "./okx.ts";
import type { FlowInfo } from "@workspace/db";
import type { Flow } from "./trade-flows.ts";

/** Deposits, withdrawals and funding of OKX and KuCoin, with their worth in dollars at that hour. */
export async function flowsOf(exchange: "okx" | "kucoin", moves: Move[], funding: Funding[], request: typeof fetch = fetch): Promise<Flow[]> {
  const rows = [...moves.map(m => ({ ...m, symbol: null as string | null })), ...funding.map(f => ({ ...f, info: undefined as FlowInfo | undefined }))];
  const price = await dollarPrices(rows.filter(r => !DOLLAR_COINS.includes(r.coin)).map(r => ({ coin: r.coin, time: r.time })), request, "1h");
  return rows.map(r => {
    const d = price(r.coin, r.time), paid = r.symbol === null, inverse = !paid && /USD_(PERP|\d{6})$/.test(r.symbol!);
    return {
      key: paid ? r.id : `${exchange}:funding:${r.id}`, exchange, wallet: paid ? "account" : inverse ? "coinm" : "usdm", at: new Date(r.time),
      kind: paid ? (r.amount > 0 ? "deposit" as const : "withdrawal" as const) : "funding" as const, via: paid ? "crypto" : "funding", coin: r.coin,
      info: r.info ?? null, amount: r.amount, usd: d === null ? null : r.amount * d, symbol: paid ? null : inverse ? r.symbol : readSymbol(r.symbol!, exchange, "futures")?.symbol ?? r.symbol,
    };
  });
}
