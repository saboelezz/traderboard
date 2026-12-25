/**
 * The example account (api-server/src/lib/example-account.ts): invented trades anyone can look at.
 * The choice belongs to one browser tab, so example numbers never appear in another tab that is
 * open on the customer's own account. Every API request of that tab then carries "x-example: 1";
 * the server answers it with the example's data only, and refuses to save anything.
 */
const KEY = "tb_example";
/** Sent when the server refused to save something because this is the example. */
export const EXAMPLE_LOCKED = "tb:example-locked";

const read = (): boolean => { try { return sessionStorage.getItem(KEY) === "1"; } catch { return false; } };
/** Fixed while the page is loaded: entering and leaving both load the page again, so no numbers are mixed. */
export const inExample = read();

const home = import.meta.env.BASE_URL.replace(/\/$/, "");
export function enterExample(): void {
  try { sessionStorage.setItem(KEY, "1"); } catch { return; }
  window.location.assign(`${home}/`);
}
export function leaveExample(to = "/"): void {
  try { sessionStorage.removeItem(KEY); } catch { /* nothing stored */ }
  window.location.assign(`${home}${to}`);
}

if (inExample) {
  const send = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), window.location.href);
    if (url.origin !== window.location.origin || !url.pathname.startsWith("/api/")) return send(input, init);
    const req = new Request(input, init);
    req.headers.set("x-example", "1");
    const res = await send(req);
    // After the page's own "could not save" message, so the reason is what stays on screen.
    if (req.method !== "GET" && res.status === 403) setTimeout(() => window.dispatchEvent(new Event(EXAMPLE_LOCKED)), 150);
    return res;
  };
}
