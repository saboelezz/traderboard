import { createRoot } from "react-dom/client";
// First: in the example account every request needs its mark.
import "./lib/example";
import "./lib/density";
import App from "./App";
import { registerWorker } from "./lib/push";
import "./index.css";

// The API groups trades by the customer's own days, so it needs their time zone.
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
document.cookie = `tb_tz=${encodeURIComponent(zone)}; path=/; max-age=31536000; SameSite=Lax`;

createRoot(document.getElementById("root")!).render(<App />);

// Lets phone alerts open the right page when tapped (public/sw.js).
void registerWorker();
