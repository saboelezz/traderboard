import { useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Pencil, Plus, StickyNote, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { PRESET_TAGS } from "@/lib/preset-tags";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

/**
 * A trade's tags and note in the Trades list, changed in place. Tags are saved as they are clicked;
 * the note is saved with its button or when the box closes, so nothing typed is lost.
 * The row needs the class "group", so the pencil can appear as the mouse passes over it.
 */
async function send(url: string, method: string, body?: unknown) {
  const r = await fetch(url, { method, ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

export default function TradeNotes({ id, symbol, tags: savedTags, note: savedNote, suggestions }: {
  id: number; symbol: string; tags: string[]; note: string | null; suggestions: string[];
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  // What the server last confirmed; the list's own copy is refreshed when the box closes.
  const [own, setOwn] = useState<{ tags?: string[]; note?: string }>({});
  const tags = own.tags ?? savedTags;
  const note = own.note ?? savedNote ?? "";
  const [draft, setDraft] = useState("");
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState("");
  const changed = useRef(false);

  const run = async (work: () => Promise<void>) => {
    setBusy(true); setFailed("");
    try { await work(); changed.current = true; return true; }
    catch (e) {
      setFailed(e instanceof Error && e.message === "403" ? say("The example account can't be changed.") : say("Could not save. Try again."));
      return false;
    }
    finally { setBusy(false); }
  };
  const setTag = (tag: string, on: boolean) => run(async () => {
    const r = on ? await send(`/api/tba/trades/${id}/tags`, "POST", { tag }) : await send(`/api/tba/trades/${id}/tags/${encodeURIComponent(tag)}`, "DELETE");
    setOwn(o => ({ ...o, tags: r.tags }));
  });
  const saveNote = () => run(async () => {
    await send(`/api/trade-story/${id}/note`, "PUT", { note: draft });
    setOwn(o => ({ ...o, note: draft }));
  });
  const addTyped = async (e: FormEvent) => {
    e.preventDefault();
    const v = typed.trim();
    // "fomo" and "FOMO" are one tag, or the Behaviour page would count them apart.
    const known = [...tags, ...suggestions, ...PRESET_TAGS].find(x => x.toLowerCase() === v.toLowerCase()) ?? v;
    if (!v || tags.includes(known)) { setTyped(""); return; }
    if (await setTag(known, true)) setTyped("");
  };
  const refresh = async () => {
    if (!changed.current) return;
    changed.current = false;
    await qc.invalidateQueries();
    setOwn({});
  };
  const change = async (next: boolean) => {
    if (next) { setDraft(note); setTyped(""); setFailed(""); setOpen(true); return; }
    // A save that fails keeps the box open, with the words still in it.
    if (draft !== note && !(await saveNote())) return;
    setOpen(false);
    void refresh();
  };

  const offers = [...new Set([...suggestions, ...PRESET_TAGS])].filter(x => !tags.includes(x)).slice(0, 14);
  const empty = tags.length === 0 && !note;
  return (
    <Popover open={open} onOpenChange={next => void change(next)}>
      <PopoverTrigger aria-label={say("Tags and note for {symbol}", { symbol })}
        className="flex w-full min-w-10 items-center gap-1 rounded-md border border-transparent px-1 py-1 text-start hover:border-border hover:bg-card focus-visible:outline-2 focus-visible:outline-primary data-[state=open]:border-primary">
        {tags.length > 0 && (
          <span className="flex flex-wrap gap-1">
            {tags.slice(0, 3).map(tag => <Badge key={tag} variant="secondary" className="text-[10px]">{say(tag)}</Badge>)}
            {tags.length > 3 && <Badge variant="secondary" className="text-[10px]">+{tags.length - 3}</Badge>}
          </span>
        )}
        {note && <span title={note.length > 300 ? note.slice(0, 300) + "…" : note} className="shrink-0"><StickyNote className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-label={say("Has a note")} /></span>}
        <Pencil aria-hidden className={cn("h-3.5 w-3.5 shrink-0 text-muted-foreground transition-opacity group-hover:opacity-100 group-focus-within:opacity-100", empty ? "opacity-40" : "opacity-0")} />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-semibold"><bdi dir="ltr">{symbol}</bdi></p>
          {busy && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-label={say("Saving")} />}
        </div>
        <div className="space-y-2">
          {tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {tags.map(x => (
                <span key={x} className="inline-flex items-center gap-1 rounded-full bg-primary/10 border border-primary/40 ps-2 pe-1 py-0.5 text-xs font-medium">
                  {say(x)}
                  <button type="button" disabled={busy} aria-label={say("Remove {tag}", { tag: x })} onClick={() => void setTag(x, false)} className="rounded-full p-0.5 hover:bg-primary/20"><X className="h-3 w-3" /></button>
                </span>
              ))}
            </div>
          )}
          <form onSubmit={e => void addTyped(e)} className="flex gap-1.5">
            <input value={typed} onChange={e => setTyped(e.target.value)} maxLength={40} aria-label={say("Your own tag")} placeholder={say("Your own tag")}
              className="h-8 min-w-0 flex-1 rounded-md border border-border bg-background px-2 text-sm" />
            <Button type="submit" size="sm" variant="outline" className="h-8 px-2" aria-label={say("Add tag")} disabled={!typed.trim() || busy}><Plus className="h-4 w-4" /></Button>
          </form>
          <div className="flex flex-wrap gap-1">
            {offers.map(x => (
              <button key={x} type="button" disabled={busy} onClick={() => void setTag(x, true)} className="rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground">+ {say(x)}</button>
            ))}
          </div>
        </div>
        <div className="space-y-2">
          <textarea value={draft} onChange={e => setDraft(e.target.value)} rows={3} maxLength={4000} aria-label={say("Note")}
            onKeyDown={e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void change(false); } }}
            placeholder={say("Why you took it, how you felt, what you would do differently…")}
            className="w-full rounded-md border border-border bg-background p-2 text-sm" />
          {failed && <p role="alert" className="text-xs text-red-600 dark:text-red-400">{failed}</p>}
          <div className="flex items-center justify-end gap-2">
            {draft !== note && <Button size="sm" variant="ghost" disabled={busy} onClick={() => { setDraft(note); setFailed(""); }}>{say("Undo")}</Button>}
            <Button size="sm" disabled={busy} onClick={() => void change(false)}>{draft !== note ? say("Save note") : say("Done")}</Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
