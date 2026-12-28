import { useMemo, useState } from "react";
import { LiveSince } from "@/components/Live";
import { NewsCredits, Story, useNews } from "@/components/NewsBits";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/lib/i18n";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";
import { CARD, LiteHead, LoadFailed, MoreInAdvanced } from "./parts";

const PAGE = 12;
const TOPICS = [["all", "All news"], ["mine", "My coins"], ["big", "Can move the market"]] as const;

/** News in Lite: the newest stories, and two ways to narrow them. */
export default function LiteNews() {
  const { t, lang } = useI18n(), { data, isError, refetch, dataUpdatedAt } = useNews(lang), [topic, setTopic] = useState<(typeof TOPICS)[number][0]>("all"), [shown, setShown] = useState(PAGE);
  const list = useMemo(() => (data?.articles ?? []).filter(a => topic === "all" || (topic === "mine" ? a.coins.length > 0 : !!a.subject)), [data, topic]);
  return (
    <div className="space-y-4 pb-10">
      <LiteHead title={t("nav.news")}>
        {data && data.checkedAt > 0 && <LiveSince age={(data.now - data.checkedAt) / 1000} got={dataUpdatedAt} within={5 * 60} />}
        <div className="seg text-sm" role="group" aria-label={say("Topic")}>
          {TOPICS.map(([k, name]) => <button key={k} type="button" aria-pressed={topic === k} onClick={() => { setTopic(k); setShown(PAGE); }} className={cn("px-4 max-md:px-2.5 py-1.5 font-semibold", topic !== k && "text-muted-foreground")}>{say(name)}</button>)}
        </div>
      </LiteHead>
      {isError ? <LoadFailed onRetry={() => refetch()} /> : !data ? <Skeleton className="h-96 rounded-2xl" /> : <>
        {list.length ? <ul className={cn(CARD, "divide-y divide-border/70 overflow-hidden !p-0")}>{list.slice(0, shown).map(a => <li key={a.id} className="py-1"><Story a={a} day /></li>)}</ul>
          : <p className={cn(CARD, "text-center text-[15px] text-muted-foreground")}>{topic === "mine" ? say("No news about your coins right now.") : say("No recent stories match. Try another topic or outlet.")}</p>}
        {list.length > shown && <div className="flex justify-center"><Button size="sm" variant="outline" onClick={() => setShown(shown + PAGE)}>{say("Show more")}</Button></div>}
        <NewsCredits sources={data.sources} />
      </>}
      <MoreInAdvanced>{say("For more topics, and a choice of outlets and coins:")}</MoreInAdvanced>
    </div>
  );
}
