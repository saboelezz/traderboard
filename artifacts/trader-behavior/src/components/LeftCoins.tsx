import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { localMinute } from "@/lib/dates";
import { readAmount } from "@/lib/read-amount";
import { say, when } from "@/lib/say";

/** Where coins went that were bought and never sold here: found by the site, or told by the customer ("mine": still theirs, in another wallet). */
export type LeftTo = "futures" | "sent" | "sold" | "mine" | null;
const ENDED = {
  futures: () => say("These coins moved to your futures account and did not come back. The trade ends on that day, at that day's price."),
  sent: () => say("These coins left your account. The trade ends on that day, at that day's price."),
  sold: () => say("These coins were sold or swapped. The trade ends on that day."),
  mine: () => say("You still have these coins in another wallet, so the trade stays open."),
};
const WRONG: Record<string, () => string> = {
  before: () => say("That day is before you bought them."), future: () => say("That day is still to come."), no_price: () => say("No price was found for that day. Please type it."),
};

/** Asks what became of the coins of one trade, or says what is known and lets the customer correct it. */
export function LeftCoins({ id, openedAt, closedAt, left }: { id: number; openedAt: string; closedAt: string | null; left: LeftTo }) {
  const qc = useQueryClient(), [, go] = useLocation();
  const [asking, setAsking] = useState(!left), [to, setTo] = useState<"sold" | "sent" | null>(null), [day, setDay] = useState(""), [price, setPrice] = useState("");
  const typed = readAmount(price), badPrice = typed != null && !(typed > 0);
  const save = useMutation({
    mutationFn: async (body: object) => {
      const r = await fetch(`/api/trades/${id}/left`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }), answer = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(answer.code ?? "failed");
      return answer.id as number;
    },
    onSuccess: now => { setAsking(false); setTo(null); void qc.invalidateQueries(); if (now !== id) go(`/trade/${now}`, { replace: true }); },
  });
  return (
    <section className="space-y-3 rounded-xl border border-primary/40 bg-card p-4 text-sm">
      {!asking && left ? (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p>{ENDED[left]()}{closedAt && left !== "mine" && <span className="text-muted-foreground"> {when(closedAt, { dateStyle: "medium" })}</span>}</p>
          <Button size="sm" variant="outline" onClick={() => setAsking(true)}>{say("Correct this")}</Button>
        </div>
      ) : <>
        <div>
          <h2 className="font-semibold">{say("Do you still have these coins?")}</h2>
          <p className="text-muted-foreground">{say("We see that you bought them, but no sale.")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant={to === "sold" ? "default" : "outline"} aria-pressed={to === "sold"} onClick={() => setTo("sold")}>{say("Sold or swapped")}</Button>
          <Button size="sm" variant={to === "sent" ? "default" : "outline"} aria-pressed={to === "sent"} onClick={() => setTo("sent")}>{say("Sent or lost")}</Button>
          <Button size="sm" variant="outline" disabled={save.isPending} onClick={() => save.mutate({ to: "mine" })}>{say("I still have them")}</Button>
        </div>
        {to && (
          <form className="flex flex-wrap items-end gap-3" onSubmit={e => { e.preventDefault(); if (day && !badPrice) save.mutate({ to, day, price: typed }); }}>
            <label className="space-y-1"><span className="block text-xs text-muted-foreground">{say("On which day?")}</span>
              <Input type="date" required className="w-44" value={day} min={localMinute(new Date(openedAt)).slice(0, 10)} max={localMinute(new Date()).slice(0, 10)} onChange={e => setDay(e.target.value)} /></label>
            <label className="space-y-1"><span className="block text-xs text-muted-foreground">{say("Price of one coin, in dollars")}</span>
              <Input inputMode="decimal" dir="ltr" className="w-52 tabular-nums rtl:text-right" aria-invalid={badPrice || undefined} placeholder={say("Empty: that day's price")} value={price} onChange={e => setPrice(e.target.value)} /></label>
            <Button type="submit" size="sm" className="h-9" disabled={!day || badPrice || save.isPending}>{say("Close this trade")}</Button>
          </form>
        )}
        {save.isError && <p role="alert" className="text-destructive">{(WRONG[save.error.message] ?? (() => say("This could not be saved. Please try again.")))()}</p>}
      </>}
    </section>
  );
}
