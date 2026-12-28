import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { getJson } from "@/lib/get-json";
import { say } from "@/lib/say";
import type { PlanMarket, RuleId, Rules, StrategyId } from "@/lib/strategies";

/** The strategy the customer chose, and how their trades keep to it. Data: api-python/traderboard/plan.py. */
export interface Plan { strategy: StrategyId; market: PlanMarket; rules: Rules; since: string }
interface PlanState { plan: Plan | null; finished: number; spot: number; futures: number; usualHours: number | null }
export interface Score {
  trades: number; kept: number; keptNet: number; pastNet: number; rules: { id: RuleId; trades: number }[];
  past: { id: number; openedAt: string; symbol: string; net: number; rules: Rules }[];
}
export interface OpenTrade { id: number; symbol: string; side: "long" | "short"; openedAt: string; hoursOpen: number; moved: number | null; rules: Rules; before: boolean; upToDate: boolean }

const KEY = ["plan"];
/** `enabled`: false for visitors, who have none. */
export const usePlan = (enabled = true) => useQuery<PlanState>({ queryKey: KEY, queryFn: () => getJson("/api/plan"), staleTime: 60_000, enabled });

/** The last 100 trades set against these rules; with `since`, those before that moment and those after it. */
export function usePlanCheck(market: PlanMarket, rules: Rules, since?: string) {
  const query = new URLSearchParams({ market, rules: JSON.stringify(rules), ...(since && { since }) }).toString();
  return useQuery<{ before: Score; since: Score | null }>({ queryKey: ["plan-check", query], queryFn: () => getJson(`/api/plan/check?${query}`), enabled: Object.keys(rules).length > 0, placeholderData: keepPreviousData });
}
export const usePlanOpen = () => useQuery<{ open: OpenTrade[]; by?: string; page?: string }>({ queryKey: ["plan-open"], queryFn: () => getJson("/api/plan/open"), refetchInterval: 60_000 });

/** Saves a plan, or with null lets it go. */
export function useSavePlan() {
  const qc = useQueryClient(), { toast } = useToast();
  return useMutation({
    mutationFn: async (plan: Omit<Plan, "since"> | null): Promise<{ plan: Plan | null }> => {
      const r = await fetch("/api/plan", plan ? { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(plan) } : { method: "DELETE" });
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    },
    onSuccess: ({ plan }) => {
      qc.setQueryData<PlanState>(KEY, d => d && { ...d, plan });
      for (const k of ["plan-check", "plan-open", "notifications"]) void qc.invalidateQueries({ queryKey: [k] });
    },
    onError: () => toast({ title: say("Your strategy could not be saved. Please try again."), variant: "destructive" }),
  });
}
