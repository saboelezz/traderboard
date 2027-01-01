// First: in the example account every request needs its mark.
import { inExample } from "./lib/example";
import { langHere, OPEN_PAGES, thisPage } from "./lib/address";
import { ahead, meetSignIn, member, pageOf, quietly } from "./lib/ahead";
import { firstLang, firstOf } from "./lib/languages";
import { loadLang, say, setSayLang } from "./lib/say";

/**
 * The first step, kept small so that it is here at once. It asks for everything the first page needs in one go (the program in draw.tsx,
 * the words of the reader's language, the page at this address) and draws as soon as all of it has come. Everything imported above is
 * part of this step, so nothing large belongs there.
 */

// After a new version is published, a tab left open asks for files that are gone: load the new version, once a minute at most.
// Without a line the page stays as it is, and what is missing comes when the line is back (lib/later.tsx).
window.addEventListener("vite:preloadError", ev => {
  if (!navigator.onLine || Date.now() - Number(sessionStorage.getItem("tb_reloaded") ?? 0) < 60_000) return;
  ev.preventDefault();
  sessionStorage.setItem("tb_reloaded", String(Date.now()));
  window.location.reload();
});

// The API groups trades by the customer's own days, so it needs their time zone.
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
document.cookie = `tb_tz=${encodeURIComponent(zone)}; path=/; max-age=31536000; SameSite=Lax`;

// An iPhone enlarges the whole page when a field with small text is tapped. This stops that; two fingers still zoom.
if (/iPhone|iPod/.test(navigator.userAgent)) document.querySelector("meta[name=viewport]")?.setAttribute("content", "width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover");

const here = window.location.pathname, page = pageOf(here), named = langHere();
// An open page can name its language in its address (lib/address.ts). A visitor goes on reading in it where addresses name none. Members keep the language they chose, at the address they know.
if (!member && !localStorage.getItem("tb_lang_saved")) {
  if (named) localStorage.setItem("tb_lang", named);
  // Whoever comes to a habit from a search has read its English title there: then the country does not decide, only the browser.
  else if (page === "habits" && !localStorage.getItem("tb_lang") && !document.referrer.startsWith(window.location.origin)) localStorage.setItem("tb_lang", firstOf(navigator.languages, () => null));
}
if (named && (member || !OPEN_PAGES.includes(page))) window.history.replaceState(window.history.state, "", thisPage(null) + window.location.search + window.location.hash);
const lang = firstLang();
/** The pages whose sentences can come alone, without all the others (loadLang). */
const front = !member && ["", "what-you-get", "habits", "sign-in", "sign-up", "invite"].includes(page);
if (!inExample && (member || page === "sign-in" || page === "sign-up")) meetSignIn();
// If the language cannot be loaded, the page opens in English words.
const words = loadLang(lang, !front).catch(() => {});
ahead(here);
// A habit can be read before the site is here (.told in index.html). That text stays until the whole page can take its place, but not in another language than the reader's.
if (lang !== document.documentElement.lang) document.querySelector(".told")?.replaceChildren();
const told = front && page === "habits" ? import("./pages/Habits").then(m => m?.ready, () => {}) : null;

/** Under the waiting sign, in place of its later words (components/Loading.tsx): a line that broke off never says so by itself. */
function trouble(): void {
  const line = document.querySelector<HTMLElement>("#wait .wait-line");
  if (!line || line.textContent) return;
  setSayLang(lang);
  line.dir = "auto";
  line.style.cssText = "max-width: 24rem; padding: 0 1rem; font: 1rem/1.5 system-ui, sans-serif";
  line.textContent = say("This is taking longer than usual. Please check your internet connection, then load the page again.");
  const again = document.createElement("button");
  again.type = "button";
  again.textContent = say("Reload");
  again.style.cssText = "min-height: 2.75rem; padding: 0 1.25rem; border: 1px solid; border-radius: 99px; background: none; color: inherit; font: 600 1rem system-ui, sans-serif; cursor: pointer";
  again.onclick = () => window.location.reload();
  line.after(again);
}
const late = setTimeout(trouble, 15_000);

Promise.all([import("./draw"), words, told]).then(([program]) => {
  if (!program) return; // the new version is on its way, see above
  clearTimeout(late);
  program.draw();
  quietly();
}).catch(err => { trouble(); throw err; });
