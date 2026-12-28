/**
 * The example accounts (api-server/src/lib/example-account.ts): invented trades anyone can look at, one with coins on
 * exchanges ("1") and one with currencies and gold on MetaTrader ("mt").
 * The choice belongs to one browser tab, so example numbers never appear in another tab that is
 * open on the customer's own account. Every API request of that tab then carries "x-example";
 * the server answers it with the example's data only, and refuses to save anything.
 */
const KEY = "tb_example";
/** Sent when the server refused to save something because this is the example. */
export const EXAMPLE_LOCKED = "tb:example-locked";

export type ExampleKind = "1" | "mt";
const read = (): ExampleKind | null => { try { const kind = sessionStorage.getItem(KEY); return kind === "1" || kind === "mt" ? kind : null; } catch { return null; } };
/** Fixed while the page is loaded: entering and leaving both load the page again, so no numbers are mixed. */
export const exampleKind = read();
export const inExample = exampleKind !== null;

const home = import.meta.env.BASE_URL.replace(/\/$/, "");
export function enterExample(kind: ExampleKind = "1"): void {
  try { sessionStorage.setItem(KEY, kind); } catch { return; }
  window.location.assign(`${home}/`);
}
export function leaveExample(to = "/"): void {
  try { sessionStorage.removeItem(KEY); } catch { /* nothing stored */ }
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
