import { useEffect, useState } from "react";

/** Whether the Discipline and Risk scores show on the Dashboard. Off unless turned on in Settings. */
const KEY = "tb_scores";
const EVENT = "tb-scores";

export function getShowScores(): boolean {
  try { return localStorage.getItem(KEY) === "on"; } catch { return false; }
}
export function setShowScores(on: boolean): void {
  try { localStorage.setItem(KEY, on ? "on" : "off"); } catch { /* private mode */ }
  window.dispatchEvent(new Event(EVENT));
}
export function useShowScores(): boolean {
  const [on, setOn] = useState(getShowScores);
  useEffect(() => {
    const sync = () => setOn(getShowScores());
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener(EVENT, sync); window.removeEventListener("storage", sync); };
  }, []);
  return on;
}
