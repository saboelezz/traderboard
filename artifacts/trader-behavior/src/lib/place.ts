import { useQuery } from "@tanstack/react-query";
import { getJson } from "@/lib/get-json";
import { useI18n } from "@/lib/i18n";

/** TraderBoard opens by invitation (api-python/traderboard/invites.py). Whether this person is in, and the code they can give to others. */
export interface Place { in: boolean; code?: string; /** Null: never runs out. */ left?: number | null }
export const PLACE = ["place"];
export function usePlace() {
  const { lang } = useI18n(); // the language our email is written in
  // Someone who waits sees their door open without loading the page again.
  return useQuery<Place>({ queryKey: PLACE, queryFn: () => getJson(`/api/invites/me?lang=${lang}`), refetchInterval: q => (q.state.data?.in === false ? 60_000 : false) });
}

/** Someone this device has seen inside (components/Languages.tsx notes who it was). A place is never taken back, so they need not wait for the answer again. */
export const beenInside = (user: string | null | undefined): boolean => { try { return !!user && (localStorage.getItem("tb_lang_saved") ?? "").startsWith(`${user}:`); } catch { return false; } };

/** The code of an invite link, kept in this browser until its reader has signed up. */
const KEY = "tb_invite";
export const inviteCode = {
  get: (): string => { try { return localStorage.getItem(KEY) ?? ""; } catch { return ""; } },
  keep: (code: string): void => { try { localStorage.setItem(KEY, code); } catch { /* private mode: they can type it */ } },
  forget: (): void => { try { localStorage.removeItem(KEY); } catch { /* nothing kept */ } },
};
/** ABCD-EFGH, easier to read out and type. */
export const shownCode = (code: string): string => `${code.slice(0, 4)}-${code.slice(4)}`;
