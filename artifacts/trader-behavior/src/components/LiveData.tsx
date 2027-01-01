import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient, useIsFetching } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { inWords } from "@/lib/say";
import { getJson } from "@/lib/get-json";
import { cn } from "@/lib/utils";

/**
 * Keeps a page that is left open current, so the trader never has to reload it.
 *
 * Every CHECK_MS while the page is in view, it asks the server for a short fingerprint of
 * the trader's data (GET /api/changes). Only when that changes (a trade added on the phone,
 * a file imported in another tab, a note saved) does it reload the page's numbers. When the
 * trader's day changes at midnight, it reloads too, and tells date pickers to move "today"
 * along (event NEW_DAY). Coming back to the tab checks at once.
 */
export const CHECK_MS = 15_000;
export const NEW_DAY = "tb:new-day";
const CHANGES_KEY = ["changes"];

const TEXT = {
  en: { now: "Updated just now", min: "Updated {n} min ago", refresh: "Refresh now" },
  ar: { now: "تحدّث الآن", min: "تحدّث قبل {n} د", refresh: "حدّث الآن" },
  tr: { now: "Az önce güncellendi", min: "{n} dk önce güncellendi", refresh: "Şimdi yenile" },
  zh: { now: "刚刚更新", min: "{n} 分钟前更新", refresh: "立即刷新" },
  ru: { now: "Обновлено только что", min: "Обновлено {n} мин назад", refresh: "Обновить сейчас" },
  es: { now: "Actualizado ahora", min: "Actualizado hace {n} min", refresh: "Actualizar ahora" },
  ko: { now: "방금 업데이트됨", min: "{n}분 전 업데이트", refresh: "지금 새로 고침" },
} as const;

export default function LiveData() {
  const { lang } = useI18n();
  const text = TEXT[lang as keyof typeof TEXT] ?? inWords(TEXT.en);
  const qc = useQueryClient();
  const busy = useIsFetching({ predicate: q => q.queryKey[0] !== CHANGES_KEY[0] }) > 0;
  const seen = useRef<{ version: string; today: string } | null>(null);
  const [updatedAt, setUpdatedAt] = useState(() => Date.now());
  const [, tick] = useState(0);

  const { data, refetch } = useQuery<{ version: string; today: string }>({
    queryKey: CHANGES_KEY,
    queryFn: () => getJson("/api/changes"),
    refetchInterval: CHECK_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: "always",
    staleTime: 0,
    retry: false,
  });

  const reloadAll = () => qc.invalidateQueries({ predicate: q => q.queryKey[0] !== CHANGES_KEY[0] });

  useEffect(() => {
    if (!data) return;
    const before = seen.current;
    seen.current = data;
    if (!before) return;
    if (before.today !== data.today) window.dispatchEvent(new CustomEvent(NEW_DAY, { detail: data.today }));
    if (before.version !== data.version || before.today !== data.today) {
      void reloadAll().then(() => setUpdatedAt(Date.now()));
    }
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  // Anything this page saved reloads the numbers too: show that as an update.
  useEffect(() => { if (!busy) setUpdatedAt(Date.now()); }, [busy]);
  // Keep "n min ago" moving.
  useEffect(() => {
    const id = setInterval(() => tick(n => n + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  const minutes = Math.floor((Date.now() - updatedAt) / 60_000);
  const label = minutes < 1 ? text.now : text.min.replace("{n}", String(minutes));
  return (
    <button
      type="button"
      onClick={() => { void refetch(); void reloadAll().then(() => setUpdatedAt(Date.now())); }}
      title={text.refresh}
      aria-label={`${label}. ${text.refresh}`}
      className="flex items-center gap-1.5 h-8 max-md:h-10 px-2 rounded-md text-xs text-muted-foreground hover:bg-muted hover:text-foreground transition-colors me-auto"
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", busy ? "bg-amber-500" : "bg-green-500")} />
      <RefreshCw className={cn("h-3.5 w-3.5", busy && "animate-spin")} />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
