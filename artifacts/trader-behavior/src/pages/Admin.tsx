import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { ExternalLink, ShieldAlert } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { BringIn } from "@/components/BringIn";
import { FeedbackInbox } from "@/components/FeedbackInbox";
import { WaitingList } from "@/components/WaitingList";
import { getJson } from "@/lib/get-json";
import { useLibraryText } from "@/lib/library-text";

/** The research library in numbers, for admins (the server checks; this page only shows). */
interface Row<K = string> { key: K; n: number }
interface Stats {
  built: string; source: string; total: number; core: number; withDoi: number; crypto: number;
  streams: (Row & { topics: Row[] })[]; kinds: Row[]; markets: Row[]; decades: Row<number>[]; habits: Row[];
  mostCited: { id: string; title: string; year: number | null; cited: number; doi: string | null }[];
}

export default function Admin() {
  const lx = useLibraryText();
  const { data, isLoading, isError } = useQuery<Stats>({ queryKey: ["admin-library"], queryFn: () => getJson("/api/admin/library"), retry: false });
  if (isLoading) return <Skeleton className="h-96 w-full rounded-xl" />;
  if (isError || !data) {
    return <p className="rounded-xl border border-border bg-card p-4 text-sm flex items-center gap-2"><ShieldAlert className="h-4 w-4 text-amber-500" />{lx("adminNo")}</p>;
  }
  const max = (rows: Row<unknown>[]) => Math.max(1, ...rows.map(r => r.n));
  const Bars = ({ title, rows, label }: { title: string; rows: Row<unknown>[]; label: (k: unknown) => string }) => (
    <div className="rounded-xl border border-border bg-card p-3 space-y-1.5">
      <h2 className="text-sm font-semibold">{title}</h2>
      {rows.map(r => (
        <div key={String(r.key)} className="grid grid-cols-[minmax(0,13rem)_1fr_3rem] items-center gap-2 text-xs">
          <span className="truncate">{label(r.key)}</span>
          <span className="h-2 rounded bg-muted overflow-hidden"><span className="block h-full bg-primary" style={{ width: `${(r.n / max(rows)) * 100}%` }} /></span>
          <bdi dir="ltr" className="text-end tabular-nums">{r.n}</bdi>
        </div>
      ))}
    </div>
  );
  return (
    <div className="max-w-6xl mx-auto space-y-4 pb-20">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{lx("adminTitle")}</h1>
      </div>
      <WaitingList />
      <FeedbackInbox />
      <BringIn />
      <div>
        <p className="text-sm text-muted-foreground">{lx("adminSubtitle")} {lx("built", { d: data.built, s: data.source })}</p>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {([["resTotal", data.total], ["resCore", data.core], ["withDoi", data.withDoi], ["resCrypto", data.crypto]] as const).map(([k, n]) => (
          <div key={k} className="rounded-xl border border-border bg-card p-3">
            <div className="text-2xl font-bold tabular-nums"><bdi dir="ltr">{n}</bdi></div>
            <div className="text-[11px] text-muted-foreground">{lx(k)}</div>
          </div>
        ))}
      </div>
      <div className="grid md:grid-cols-2 gap-3">
        <Bars title={lx("byStream")} rows={data.streams} label={k => lx(`s_${k}`)} />
        <Bars title={lx("byKind")} rows={data.kinds} label={k => lx(k === "book" ? "books" : k === "review" ? "reviews" : "studies")} />
        <Bars title={lx("byMarket")} rows={data.markets} label={k => lx(`m_${k}`)} />
        <Bars title={lx("byDecade")} rows={data.decades} label={k => `${k}s`} />
        <Bars title={lx("byHabit")} rows={data.habits} label={k => lx(`h_${k}`)} />
      </div>
      <div className="grid md:grid-cols-2 gap-3">
        {data.streams.map(s => (
          <div key={s.key} className="rounded-xl border border-border bg-card p-3">
            <h2 className="text-sm font-semibold mb-1.5">{lx(`s_${s.key}`)} · <bdi dir="ltr">{s.n}</bdi></h2>
            <table className="w-full text-xs">
              <thead className="text-muted-foreground"><tr><th className="text-start font-normal pb-1">{lx("byTopic")}</th><th className="text-end font-normal pb-1">{lx("works")}</th></tr></thead>
              <tbody>{s.topics.map(t => <tr key={t.key} className="border-t border-border"><td className="py-1">{lx(`t_${t.key}`)}</td><td className="py-1 text-end tabular-nums"><bdi dir="ltr">{t.n}</bdi></td></tr>)}</tbody>
            </table>
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-border bg-card p-3 space-y-1">
        <h2 className="text-sm font-semibold">{lx("mostCited")}</h2>
        {data.mostCited.map(m => (
          <div key={m.id} className="flex items-baseline justify-between gap-3 text-xs border-t border-border pt-1">
            <a href={m.doi ?? "#"} target="_blank" rel="noreferrer" dir="ltr" className="hover:underline truncate">{m.title} {m.year ? `(${m.year})` : ""}</a>
            <span className="shrink-0 tabular-nums text-muted-foreground inline-flex items-center gap-1"><bdi dir="ltr">{m.cited.toLocaleString("en-US")}</bdi><ExternalLink className="h-3 w-3" /></span>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">{lx("refresh")} <Link href="/library" className="text-primary hover:underline">{lx("openLibrary")}</Link></p>
    </div>
  );
}
