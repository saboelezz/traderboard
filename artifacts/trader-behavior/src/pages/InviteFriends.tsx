import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { shownCode, usePlace } from "@/lib/place";
import { say } from "@/lib/say";

/** The code and link a member can give to others. */
export default function InviteFriends() {
  const { data, isError, refetch } = usePlace(), [copied, setCopied] = useState(false);
  if (!data?.code) {
    return isError ? <div className="space-y-3 rounded-xl border border-border p-6 text-sm"><p>{say("That did not work. Please try again.")}</p><Button size="sm" variant="outline" onClick={() => refetch()}>{say("Try again")}</Button></div>
      : <Skeleton className="h-64 rounded-xl" />;
  }
  const { code, left } = data, link = `${window.location.origin}${import.meta.env.BASE_URL}invite/${code}`;
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{say("Invite friends")}</h1>
        <p className="mt-1 text-muted-foreground">{left === 0 ? say("All your invites are used. Thank you for bringing your friends.") : say("Send this link. Whoever opens it and signs up comes straight in.")}</p>
      </div>
      {left !== 0 && (
        <section className="space-y-4 rounded-2xl border border-border bg-card p-5">
          <div className="flex flex-wrap gap-2">
            <Input readOnly dir="ltr" value={link} aria-label={say("Invite friends")} onFocus={e => e.target.select()} className="h-11 min-w-0 flex-1 basis-60 text-base" />
            <Button className="h-11" onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(true), () => { /* the link can be copied by hand */ })}>{copied ? say("Copied") : say("Copy link")}</Button>
          </div>
          <p>{say("Or give them the code")}: <bdi dir="ltr" className="font-bold tracking-widest">{shownCode(code)}</bdi></p>
          <p className="text-sm text-muted-foreground">{left == null ? say("Your invites never run out.") : say("{n} invites left", { n: left })}</p>
        </section>
      )}
    </div>
  );
}
