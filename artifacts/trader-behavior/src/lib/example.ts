/**
 * The example accounts (api-server/src/lib/example-account.ts): invented trades anyone can look at, one with coins on
 * exchanges ("1"), one with currencies and gold on MetaTrader ("mt"), and one trader with both ("both").
 * The choice belongs to one browser tab, so example numbers never appear in another tab that is
 * open on the customer's own account. Every API request of that tab then carries "x-example";
 * the server answers it with the example's data only, and refuses to save anything.
 */
const KEY = "tb_example";
/** Sent when the server refused to save something because this is the example. */
export const EXAMPLE_LOCKED = "tb:example-locked";

const KINDS = ["1", "mt", "both"] as const;
export type ExampleKind = (typeof KINDS)[number];
const forget = (): void => { try { sessionStorage.removeItem(KEY); } catch { /* nothing stored */ } };
/** The page an example was opened from carries a mark in the browser's history, so the Back button leads out of the example to that page. */
const read = (): ExampleKind | null => {
  if (window.history.state?.tbFront) forget();
  try { const kind = sessionStorage.getItem(KEY); return KINDS.find(k => k === kind) ?? null; } catch { return null; }
};
/** Fixed while the page is loaded: entering and leaving both load the page again, so no numbers are mixed. */
export const exampleKind = read();
export const inExample = exampleKind !== null;
/** The month every page opens on. In the first half of a month there is little to see in it yet, so an example opens on the one before. */
const now = new Date(), early = inExample && now.getDate() < 15;
export const openMonth = early ? "lastMonth" : "month";
/** The year that month is in. */
export const openYear = now.getFullYear() - +(early && !now.getMonth());
// The browser may bring that page back as it was, without loading it again.
if (!inExample) window.addEventListener("pageshow", e => { if (e.persisted) forget(); });

const home = import.meta.env.BASE_URL.replace(/\/$/, "");
/** Opens the example as a step of its own in the history: the landing page has the dashboard's address, and would be replaced by it. */
const STEP = "?example";
/** Someone is coming in just now: every page starts at the top (use-scroll.ts). */
export const entering = window.location.search === STEP;
if (entering) window.history.replaceState(null, "", window.location.pathname);
export function enterExample(kind: ExampleKind = "1", to = `/${STEP}`): void {
  try { sessionStorage.setItem(KEY, kind); } catch { return; }
  if (inExample) return window.location.assign(`${home}/`);
  window.history.replaceState({ ...window.history.state, tbFront: true }, "");
  window.location.assign(home + to);
}
export function leaveExample(to = "/"): void {
  forget();
  window.location.assign(`${home}${to}`);
}

if (exampleKind) {
  const send = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), window.location.href);
    if (url.origin !== window.location.origin || !url.pathname.startsWith("/api/")) return send(input, init);
    const req = new Request(input, init);
    req.headers.set("x-example", exampleKind);
    const res = await send(req);
    // After the page's own "could not save" message, so the reason is what stays on screen.
    if (req.method !== "GET" && res.status === 403) setTimeout(() => window.dispatchEvent(new Event(EXAMPLE_LOCKED)), 150);
    return res;
  };
}
