import { BookOpen, Scale } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type Status = "detected" | "opposite" | "minimal" | "inconclusive" | "insufficient_data";

interface Measure {
  id: string;
  domain: string | null;
  status: Status;
  delta: number | null;
  range: [number, number] | null;
  points: number | null;
  sample: { loss: number; win: number; neededEach: number };
}

export interface Evidence {
  score: { points: number; range: [number, number] } | null;
  profile: string;
  measures: Measure[];
  result: {
    closedTrades: number;
    gross: number;
    fees: number;
    net: number;
    feesErasedProfit: boolean;
    meanNetPerTrade: number | null;
    meanRange: [number, number] | null;
    verdict: string;
  };
  tradesWithoutCloseTime: number;
}

// Only studies whose abstract or full text was checked. Details: docs/BEHAVIOR_METHOD.md
const STUDIES: Record<string, { label: string; url: string }[]> = {
  loss_holding: [
    { label: "Odean 1998", url: "https://faculty.haas.berkeley.edu/odean/papers/disposition/disposition.html" },
    { label: "Fischbacher et al. 2017", url: "https://ideas.repec.org/a/oup/rfinst/v30y2017i6p2110-2129..html" },
  ],
  size_later_in_day: [
    { label: "Coval & Shumway 2005", url: "https://ideas.repec.org/a/bla/jfinan/v60y2005i1p1-34.html" },
    { label: "Liu et al. 2010", url: "https://ideas.repec.org/a/inm/ormnsc/v56y2010i4p606-620.html" },
  ],
  size_after_loss: [
    { label: "Imas 2016", url: "https://econpapers.repec.org/RePEc:aea:aecrev:v:106:y:2016:i:8:p:2086-2109" },
    { label: "Suhonen & Saastamoinen 2018", url: "https://ideas.repec.org/a/inm/ormnsc/v64y2018i6p2797-2808.html" },
  ],
  reentry_speed: [],
  result: [
    { label: "Barber et al. 2014", url: "https://ideas.repec.org/a/eee/finmar/v18y2014icp1-24.html" },
    { label: "Barber & Odean 2000", url: "https://econpapers.repec.org/RePEc:bla:jfinan:v:55:y:2000:i:2:p:773-806" },
  ],
};

const STATUS_STYLE: Record<Status, string> = {
  detected: "border-rose-500/40 text-rose-400",
  opposite: "border-cyan-500/40 text-cyan-400",
  minimal: "border-cyan-500/40 text-cyan-400",
  inconclusive: "border-amber-500/40 text-amber-400",
  insufficient_data: "border-border text-muted-foreground",
};

function Studies({ id }: { id: string }) {
  const { t } = useI18n();
  const studies = STUDIES[id];
  return (
    <p className="text-xs text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1">
      <BookOpen className="h-3.5 w-3.5 shrink-0" />
      {studies.length === 0 ? t("evidence.noStudy") : studies.map(s => (
        <a key={s.url} href={s.url} target="_blank" rel="noreferrer" className="underline hover:text-foreground" dir="ltr">{s.label}</a>
      ))}
    </p>
  );
}

function MeasureCard({ m }: { m: Measure }) {
  const { t } = useI18n();
  const asPercent = (d: number) => Math.round((d + 1) * 50);
  return (
    <div className="bg-card border border-border rounded-xl p-5 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-semibold text-sm">{t(`evidence.${m.id}.name`)}</h3>
        <span className={cn("shrink-0 text-xs border rounded-full px-2 py-0.5", STATUS_STYLE[m.status])}>
          {t(`evidence.${m.id}.${m.status}`) === `evidence.${m.id}.${m.status}` ? t(`evidence.status.${m.status}`) : t(`evidence.${m.id}.${m.status}`)}
        </span>
      </div>
      {m.delta != null && m.range ? (
        <>
          <p className="text-sm">
            <span className="text-2xl font-bold me-2">{asPercent(m.delta)}%</span>
            <span className="text-muted-foreground">{t(`evidence.${m.id}.meaning`)}</span>
          </p>
          <p className="text-xs text-muted-foreground">
            {t("evidence.evenIs50")} {t("evidence.likelyRange")}: {asPercent(m.range[0])}–{asPercent(m.range[1])}%.
            {m.points == null ? ` ${t("evidence.notScored")}` : m.status !== "inconclusive" && ` ${t("evidence.points")}: ${m.points}/100.`}
          </p>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          {t(m.id === "size_later_in_day" ? "evidence.needDays" : "evidence.needTrades")}{" "}
          {t("evidence.afterLoss")} {Math.min(m.sample.loss, m.sample.neededEach)}/{m.sample.neededEach} · {t("evidence.afterWin")} {Math.min(m.sample.win, m.sample.neededEach)}/{m.sample.neededEach}
        </p>
      )}
      <p className="text-xs leading-relaxed text-muted-foreground">{t(`evidence.${m.id}.study`)}</p>
      {m.status === "detected" && m.domain && (
        <p className="text-sm leading-relaxed border-s-2 border-primary ps-3">{t(`evidence.tips.${m.domain}`)}</p>
      )}
      <Studies id={m.id} />
    </div>
  );
}

export default function BehaviorEvidence({ evidence }: { evidence: Evidence }) {
  const { t } = useI18n();
  const { score, profile, measures, result, tradesWithoutCloseTime } = evidence;
  const money = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });

  return (
    <section className="space-y-4">
      <div className="bg-card border border-primary/20 rounded-xl p-6 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <h2 className="text-sm text-muted-foreground">{t("evidence.title")}</h2>
            <p className="text-xl font-bold">{t(`evidence.profiles.${profile}.name`)}</p>
            <p className="text-sm text-muted-foreground leading-relaxed">{t(`evidence.profiles.${profile}.text`)}</p>
          </div>
          <div className="text-end">
            <p className="text-3xl font-bold" dir="ltr">{score ? <>{score.points}<span className="text-base font-normal text-muted-foreground">/100</span></> : "—"}</p>
            <p className="text-xs text-muted-foreground">
              {score ? `${t("evidence.likelyRange")}: ${score.range[0]}–${score.range[1]}` : t("evidence.noScore")}
            </p>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">{t("evidence.scoreNote")}</p>
        {tradesWithoutCloseTime > 0 && (
          <p className="text-xs text-amber-400">{tradesWithoutCloseTime} {t("evidence.missingClose")}</p>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {measures.map(m => <MeasureCard key={m.id} m={m} />)}
      </div>

      <div className="bg-card border border-border rounded-xl p-5 space-y-3">
        <h3 className="font-semibold text-sm flex items-center gap-2"><Scale className="h-4 w-4 text-primary" />{t("evidence.result.name")}</h3>
        <p className="text-sm">{t(`evidence.result.${result.verdict}`)}</p>
        {result.meanNetPerTrade != null && result.meanRange && (
          <p className="text-xs text-muted-foreground">
            {t("evidence.result.perTrade")}: <span dir="ltr">{money(result.meanNetPerTrade)}</span> ({t("evidence.likelyRange")}: <span dir="ltr">{money(result.meanRange[0])} – {money(result.meanRange[1])}</span>)
          </p>
        )}
        {result.feesErasedProfit && (
          <p className="text-sm text-rose-400">{t("evidence.result.fees")} <span dir="ltr">({money(result.gross)} − {money(result.fees)} = {money(result.net)})</span></p>
        )}
        <p className="text-xs leading-relaxed text-muted-foreground">{t("evidence.result.study")}</p>
        <Studies id="result" />
      </div>
    </section>
  );
}
