import { useQuery } from "@tanstack/react-query";
import { inExample } from "@/lib/example";
import type { Expenses } from "@/lib/expenses";
import { getJson } from "@/lib/get-json";
import { say } from "@/lib/say";

/** What the example pays for is named in the reader's language; a customer's own names stay as typed. */
const named = (e: Expenses): Expenses => ({ ...e, items: e.items.map(i => ({ ...i, name: say(i.name) })) });

/** The customer's expenses, and with dates each payment in them. Without dates yet, `enabled` must be false. */
export const useExpenses = (from = "", to = "", enabled = true) =>
  useQuery<Expenses>({ queryKey: ["expenses", from, to], queryFn: () => getJson(`/api/expenses${from ? `?from=${from}&to=${to}` : ""}`), staleTime: 30_000, enabled, select: inExample ? e => named(e) : undefined });
