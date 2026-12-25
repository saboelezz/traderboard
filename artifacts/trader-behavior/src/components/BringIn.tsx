import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { FolderInput, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { say } from "@/lib/say";

/** For admins: puts an account packed on another computer (api-python/scripts/pack_account.py) in the account signed in here. */
export function BringIn() {
  const qc = useQueryClient();
  const pick = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<"ready" | "busy" | "failed" | number>("ready");
  const send = async (file: File) => {
    setState("busy");
    const r = await fetch("/api/admin/bring-in", { method: "POST", headers: { "content-type": "application/gzip" }, body: file }).catch(() => null);
    const done = r?.ok ? ((await r.json().catch(() => null)) as { added: Record<string, number> } | null) : null;
    setState(done ? done.added.trades ?? 0 : "failed");
    if (done) void qc.invalidateQueries();
  };
  return (
    <section className="space-y-3 rounded-xl border border-border bg-card p-4">
      <div>
        <h2 className="flex items-center gap-2 text-base font-semibold"><FolderInput aria-hidden className="h-4 w-4 text-primary" />{say("Bring in an account")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{say("Choose the packed account file. It goes into the account you are signed in with and replaces the trades, notes and settings there. Connected exchanges stay.")}</p>
      </div>
      <input ref={pick} type="file" accept=".gz" className="hidden" aria-label={say("Choose the file")}
        onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void send(f); }} />
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" disabled={state === "busy"} onClick={() => pick.current?.click()}>
          {state === "busy" && <Loader2 aria-hidden className="me-2 h-4 w-4 animate-spin" />}{say("Choose the file")}
        </Button>
        <p role="status" className="text-sm">
          {state === "busy" ? say("Bringing in your data…") : state === "failed" ? say("This file could not be brought in. Nothing was changed.") : typeof state === "number" ? say("Done. Trades: {n}.", { n: state }) : null}
        </p>
      </div>
    </section>
  );
}
