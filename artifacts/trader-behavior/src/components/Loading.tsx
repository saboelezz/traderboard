import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { LINES } from "@/lib/lines";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

/** The sign is drawn once, in index.html, because it has to stand there before this file has arrived. */
const first = document.getElementById("wait"), SIGN = first?.firstElementChild?.outerHTML ?? "";
/** The gentle ones, short enough to read in passing. */
const CALM = LINES.filter(l => ["calm", "patience", "slow", "breathe", "board", "straight", "yours", "plan"].includes(l.id));
const now = () => document.timeline.currentTime ?? 0;
/** One wait often has several steps: the site, the sign-in, the page, its numbers. Each step draws the sign again, and the rook walks on from where it was. */
let began = first?.getAnimations({ subtree: true })[0]?.startTime ?? now(), left = Infinity, here = 0, turn = Math.floor(Math.random() * CALM.length);
const goesOn = () => here > 0 || performance.now() - left < 400;

/** What stands on the page while it loads: the rook walking its board, and one of our lines when the wait is longer. A short wait shows nothing. `full` fills the screen. */
export function Loading({ full }: { full?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [line] = useState(() => CALM[(goesOn() ? turn : ++turn) % CALM.length].line), [long, setLong] = useState(false);
  // A connection that broke off never says so. After a while we do, with a way on.
  useEffect(() => { const wait = setTimeout(() => setLong(true), 15_000); return () => clearTimeout(wait); }, []);
  useLayoutEffect(() => {
    if (goesOn()) for (const a of box.current!.getAnimations({ subtree: true })) a.startTime = began;
    else began = now();
    here++;
    return () => { here--; left = performance.now(); };
  }, []);
  return (
    <div ref={box} role="status" aria-label={say("One moment")} className={cn("wait", full && "wait-full")}>
      <div dangerouslySetInnerHTML={{ __html: SIGN }} />
      <p className="wait-line text-balance px-4 font-name text-lg font-bold">{say(line)}</p>
      {long && (
        <div className="max-w-sm space-y-3 px-4 text-sm">
          <p className="text-balance">{say("This is taking longer than usual. Please check your internet connection, then load the page again.")}</p>
          <button type="button" onClick={() => window.location.reload()} className="min-h-11 rounded-full border border-current px-5 font-semibold hover:underline">{say("Reload")}</button>
        </div>
      )}
    </div>
  );
}
