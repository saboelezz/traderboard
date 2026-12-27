import { useQuery } from "@tanstack/react-query";
import type { Expenses } from "@/lib/expenses";
import { getJson } from "@/lib/get-json";

/** The customer's expenses, and with dates each payment in them. Without dates yet, `enabled` must be false. */
export const useExpenses = (from = "", to = "", enabled = true) =>
  useQuery<Expenses>({ queryKey: ["expenses", from, to], queryFn: () => getJson(`/api/expenses${from ? `?from=${from}&to=${to}` : ""}`), staleTime: 30_000, enabled });
