import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellRing, Smartphone } from "lucide-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { getJson } from "@/lib/get-json";
import { useI18n } from "@/lib/i18n";
import { useAlertText, type AlertKey } from "@/lib/alerts-text";
import { currentSubscription, disablePush, enablePush, permission, pushSupport } from "@/lib/push";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

/** What GET /api/alerts answers (api-python/traderboard/alerts.py). Days: bit 0 = Sunday. */
interface Slot { time: string | null; days: number }
interface Plan { checkIn: Slot; pattern: Slot; importReminder: Slot; longOpen: boolean; planDrift: boolean }
interface AlertState { ready: boolean; publicKey: string | null; plan: Plan; timeZone: string | null; devices: number }

const KEY = ["alerts"];
type Timed = Exclude<keyof Plan, "longOpen" | "planDrift">;
const ROWS: { slot: Timed; title: AlertKey; text: AlertKey; defaultTime: string }[] = [
  { slot: "checkIn", title: "checkIn", text: "checkInText", defaultTime: "08:30" },
  { slot: "pattern", title: "pattern", text: "patternText", defaultTime: "08:00" },
  { slot: "importReminder", title: "importReminder", text: "importText", defaultTime: "18:00" },
];

function DayPicker({ days, onChange, label }: { days: number; onChange: (d: number) => void; label: string }) {
  const { lang } = useI18n();
  const names = useMemo(() => {
    const f = new Intl.DateTimeFormat(`${lang}-u-nu-latn`, { weekday: "narrow" });
    const long = new Intl.DateTimeFormat(`${lang}-u-nu-latn`, { weekday: "long" });
    // 1 Jan 2023 was a Sunday; weeks start on Sunday.
    return Array.from({ length: 7 }, (_, w) => [f.format(new Date(2023, 0, 1 + w)), long.format(new Date(2023, 0, 1 + w))]);
  }, [lang]);
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1">
      {names.map(([short, long], w) => {
        const on = (days & (1 << w)) !== 0;
        return (
          <button key={w} type="button" aria-pressed={on} title={long} aria-label={long} onClick={() => onChange(days ^ (1 << w))}
            className={cn("h-8 min-w-8 rounded-md border px-1.5 text-xs transition-colors",
              on ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:text-foreground")}>
            {short}
          </button>
        );
      })}
    </div>
  );
}

export function AlertSettings() {
  const ax = useAlertText();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data } = useQuery<AlertState>({ queryKey: KEY, queryFn: () => getJson("/api/alerts") });
  const [plan, setPlan] = useState<Plan | null>(null);
  useEffect(() => { if (data) setPlan(data.plan); }, [data]);

  const support = useMemo(pushSupport, []);
  const [subscribed, setSubscribed] = useState<boolean | null>(null);
  const [blocked, setBlocked] = useState(permission() === "denied");
  useEffect(() => { currentSubscription().then(s => setSubscribed(!!s)).catch(() => setSubscribed(false)); }, []);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  const fail = () => toast({ title: ax("failed"), variant: "destructive" });
  const turnOn = useMutation({
    mutationFn: () => enablePush(data!.publicKey!),
    onSuccess: r => {
      if (r === "on") { setSubscribed(true); qc.invalidateQueries({ queryKey: KEY }); }
      else if (r === "denied") setBlocked(permission() === "denied");
      else fail();
    },
    onError: fail,
  });
  const turnOff = useMutation({
    mutationFn: disablePush,
    onSuccess: () => { setSubscribed(false); qc.invalidateQueries({ queryKey: KEY }); },
    onError: fail,
  });
  const test = useMutation({
    mutationFn: async () => {
      const r = await fetch("/api/alerts/test", { method: "POST" });
      if (!r.ok) throw new Error(String(r.status));
      return (await r.json()) as { sent: number };
    },
    onSuccess: r => toast({ title: ax(r.sent > 0 ? "testSent" : "testNone"), variant: r.sent > 0 ? "default" : "destructive" }),
    onError: fail,
  });
  const save = useMutation({
    mutationFn: async (p: Plan) => {
      const r = await fetch("/api/alerts/settings", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(p) });
      if (!r.ok) throw new Error(String(r.status));
      return (await r.json()) as AlertState;
    },
    onSuccess: s => { qc.setQueryData(KEY, s); toast({ title: ax("saved") }); },
    onError: fail,
  });

  if (!data || !plan) return null;
  const changed = JSON.stringify(plan) !== JSON.stringify(data.plan);
  const noDays = ROWS.some(r => plan[r.slot].time && plan[r.slot].days === 0);
  const setSlot = (slot: Timed, s: Partial<Slot>) => setPlan({ ...plan, [slot]: { ...plan[slot], ...s } });

  return (
    <section className="space-y-5 rounded-2xl border border-border bg-card p-6" aria-labelledby="alerts-title">
      <div className="space-y-1">
        <h2 id="alerts-title" className="flex items-center gap-2 text-lg font-semibold"><BellRing className="h-5 w-5 text-primary" />{ax("title")}</h2>
        <p className="text-sm text-muted-foreground">{ax("intro")}</p>
      </div>

      {!data.ready ? (
        <p className="rounded-lg border border-border bg-muted/40 p-3 text-sm">{ax("notReady")}</p>
      ) : (
        <>
          {/* This device */}
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-4">
            <Smartphone className="h-5 w-5 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1 basis-48">
              <p className="font-medium">{ax("device")}</p>
              <p className="text-sm text-muted-foreground">
                {support === "install-first" ? ax("installFirst")
                  : support === "unsupported" ? ax("unsupported")
                  : blocked ? ax("blocked")
                  : subscribed ? ax("deviceOn") : ax("deviceOff")}
              </p>
              {data.devices > 0 && <p className="text-xs text-muted-foreground">{ax("devices", { n: data.devices })}</p>}
            </div>
            {support === "ok" && !blocked && subscribed !== null && (
              subscribed ? (
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" disabled={test.isPending} onClick={() => test.mutate()}>{ax("test")}</Button>
                  <Button size="sm" variant="ghost" disabled={turnOff.isPending} onClick={() => turnOff.mutate()}>{ax("turnOff")}</Button>
                </div>
              ) : (
                <Button size="sm" disabled={turnOn.isPending} onClick={() => turnOn.mutate()}>{ax("turnOn")}</Button>
              )
            )}
          </div>

          {/* What to send, and when */}
          <ul className="space-y-3">
            {ROWS.map(r => {
              const s = plan[r.slot];
              const id = `alert-${r.slot}`;
              return (
                <li key={r.slot} className="space-y-3 rounded-lg border border-border p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <label htmlFor={id} className="font-medium">{ax(r.title)}</label>
                      <p className="text-sm text-muted-foreground">{ax(r.text)}</p>
                    </div>
                    <Switch id={id} checked={!!s.time} onCheckedChange={on => setSlot(r.slot, { time: on ? (data.plan[r.slot].time ?? r.defaultTime) : null })} />
                  </div>
                  {s.time && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                      <label className="flex items-center gap-2 text-sm text-muted-foreground">
                        {ax("at")}
                        <Input type="time" dir="ltr" value={s.time} onChange={e => e.target.value && setSlot(r.slot, { time: e.target.value.slice(0, 5) })} className="h-8 w-28" />
                      </label>
                      <DayPicker days={s.days} label={ax("days")} onChange={days => setSlot(r.slot, { days })} />
                    </div>
                  )}
                </li>
              );
            })}
            <li className="flex items-start justify-between gap-3 rounded-lg border border-border p-4">
              <div className="min-w-0 space-y-0.5">
                <label htmlFor="alert-longOpen" className="font-medium">{say("Trade open too long")}</label>
                <p className="text-sm text-muted-foreground">{say("Once per futures trade, when it has been open longer than 9 in 10 of your winning ones. It can come at any hour. It needs a connected exchange, so that we know the trade is still open.")}</p>
              </div>
              <Switch id="alert-longOpen" checked={plan.longOpen} onCheckedChange={longOpen => setPlan({ ...plan, longOpen })} />
            </li>
            <li className="flex items-start justify-between gap-3 rounded-lg border border-border p-4">
              <div className="min-w-0 space-y-0.5">
                <label htmlFor="alert-planDrift" className="font-medium">{say("A trade goes past your plan")}</label>
                <p className="text-sm text-muted-foreground">{say("A kind reminder of the rules you set yourself, once for each trade and rule. It can come at any hour. Open trades need a connected exchange, so that we know they are still open.")} <Link href="/my-strategy" className="font-medium text-primary hover:underline">{say("My Strategy")}</Link></p>
              </div>
              <Switch id="alert-planDrift" checked={plan.planDrift} onCheckedChange={planDrift => setPlan({ ...plan, planDrift })} />
            </li>
          </ul>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">{ax("zone", { zone })}</p>
            <div className="flex items-center gap-3">
              {noDays && <p role="alert" className="text-xs text-destructive">{ax("pickDay")}</p>}
              <Button disabled={!changed || noDays || save.isPending} onClick={() => save.mutate(plan)}>{ax(save.isPending ? "saving" : "save")}</Button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
