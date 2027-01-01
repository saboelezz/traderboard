import { useEffect } from "react";
import { useLocation } from "wouter";

/** The pages open to everyone. Only these are counted, as the privacy policy says. */
const OPEN = ["/", "/what-you-get", "/library", "/about", "/privacy", "/terms"];
const SITE = "5c9914bd-fd97-4520-86fc-6db716ed0035";

/** Counts visits and clicks on the open pages, on our own server and without cookies. Drawn only when signed out. An address typed there stays out of it (Subscribe.tsx). */
export function CountVisits() {
  const [path] = useLocation();
  const open = OPEN.includes(path) || /^\/habits(\/|$)/.test(path);
  useEffect(() => {
    if (!open || document.querySelector("script[data-website-id]")) return;
    for (const name of ["script", "recorder"]) {
      const s = document.createElement("script");
      s.src = `https://basirabi.com/u/${name}.js`;
      s.async = false;
      Object.assign(s.dataset, { websiteId: SITE, domains: "traderboard.io", excludeSearch: "true", excludeHash: "true" });
      document.head.append(s);
    }
  }, [open]);
  return null;
}

/** Sign-in and everything after it is never counted: a page that was counting starts afresh, without the counter. */
export function useNoCounting() {
  useEffect(() => { if (document.querySelector("script[data-website-id]")) window.location.reload(); }, []);
}
