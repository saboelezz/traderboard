import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getJson } from "./get-json";

/** What GET /api/guide answers (api-python/traderboard/guide.py). The guide itself is components/Guide.tsx. */
interface GuideState {
  trades: number; withoutCloseTime: number;
  report: { wins: number; losses: number; days: number; neededEach: number; neededDays: number; ready: boolean };
  lastDay: string | null; firstFinished: string | null; lastFinished: string | null; hasNote: boolean; reviewSeen: boolean; hidden: boolean;
}

export const GUIDE_KEY = ["guide"];

export function useGuide() {
  return useQuery<GuideState>({ queryKey: GUIDE_KEY, queryFn: () => getJson("/api/guide"), staleTime: 60_000, retry: 1 });
}

export function useUpdateGuide() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (change: { hidden?: boolean; reviewSeen?: true }): Promise<GuideState> => {
      const r = await fetch("/api/guide", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(change) });
      if (!r.ok) throw new Error(`Request failed (${r.status})`);
      return r.json();
    },
    onSuccess: state => qc.setQueryData(GUIDE_KEY, state),
  });
}

/** Ticks off "see your first review" once a review with trades in it is on screen. */
export function useReviewSeen(shown: boolean) {
  const { data } = useGuide();
  const { mutate } = useUpdateGuide();
  const first = shown && !!data && !data.reviewSeen;
  useEffect(() => { if (first) mutate({ reviewSeen: true }); }, [first, mutate]);
}
