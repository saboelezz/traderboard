import fs from "node:fs";
import path from "node:path";

/** The banner a link asks for with "?line=patience", if there is one (trader-behavior/public/share, drawn by scripts/banners.py). */
export function bannerOf(dir: string, asked: unknown): string | undefined {
  return typeof asked === "string" && /^[a-z]+$/.test(asked) && fs.existsSync(path.join(dir, "share", `${asked}.jpg`)) ? asked : undefined;
}

/** The address of the site itself, "https://traderboard.io", on the host it was asked for on. Undefined for a name that no browser would send. */
export function siteAddress(host: string | undefined): string | undefined {
  if (!host || !/^[a-z0-9.-]+(:\d+)?$/i.test(host)) return undefined;
  return `${/^(localhost|127\.0\.0\.1)(:|$)/i.test(host) ? "http" : "https"}://${host}`;
}

/** Apps that preview a shared link need the picture's full address, so the page names the address it was asked for on. A banner says its line itself, so the title does not say another one. */
export function withShareAddress(html: string, host: string | undefined, banner?: string): string {
  if (banner) html = html.replace("/share/opponent.jpg", `/share/${banner}.jpg`).replace(/(="og:title" content="TraderBoard Beta): [^"]*/, "$1");
  const site = siteAddress(host);
  return site ? html.replace('content="/share/', `content="${site}/share/`) : html;
}
