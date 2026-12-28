import fs from "node:fs";
import path from "node:path";

/** The banner a link asks for with "?line=patience", if there is one (trader-behavior/public/share, drawn by scripts/banners.py). */
export function bannerOf(dir: string, asked: unknown): string | undefined {
  return typeof asked === "string" && /^[a-z]+$/.test(asked) && fs.existsSync(path.join(dir, "share", `${asked}.jpg`)) ? asked : undefined;
}

/** Apps that preview a shared link need the picture's full address, so the page names the address it was asked for on. */
export function withShareAddress(html: string, host: string | undefined, banner?: string): string {
  if (banner) html = html.replace("/share/opponent.jpg", `/share/${banner}.jpg`).replace("TraderBoard Beta: Stop losing to your emotions", "TraderBoard Beta");
  if (!host || !/^[a-z0-9.-]+(:\d+)?$/i.test(host)) return html;
  const scheme = /^(localhost|127\.0\.0\.1)(:|$)/i.test(host) ? "http" : "https";
  return html.replace('content="/share/', `content="${scheme}://${host}/share/`);
}
