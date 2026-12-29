import { createRoot } from "react-dom/client";
// First: in the example account every request needs its mark.
import "./lib/example";
import "./lib/pair-words";
import "./lib/density";
import App from "./App";
import { firstLang } from "./lib/i18n";
import { loadLang } from "./lib/say";
import { registerWorker } from "./lib/push";
import "./fonts.css";
import "./index.css";

// The API groups trades by the customer's own days, so it needs their time zone.
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
document.cookie = `tb_tz=${encodeURIComponent(zone)}; path=/; max-age=31536000; SameSite=Lax`;

// An iPhone enlarges the whole page when a field with small text is tapped. This stops that; two fingers still zoom.
if (/iPhone|iPod/.test(navigator.userAgent)) document.querySelector("meta[name=viewport]")?.setAttribute("content", "width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover");

// The visitor's language comes first; if it cannot be loaded, the page opens in English words.
const draw = () => createRoot(document.getElementById("root")!).render(<App />);
loadLang(firstLang()).then(draw, draw);

// Lets phone alerts open the right page when tapped (public/sw.js).
void registerWorker();
