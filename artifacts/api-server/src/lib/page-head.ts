/**
 * What an open page says about itself before its scripts run: its language, its title, two lines about it, and where it stands in the other
 * languages. Apps that show a shared link read no further, and neither do all searches. The site's build writes the texts (heads.json, from
 * trader-behavior/scripts/heads.ts). Without that file every address gets the same page, as it did before.
 */
export interface Head { lang: string; dir: string; /** The same in every language. */ page: string; title?: string; about?: string; /** The title of a shared link, where it is another one. */ share?: string; /** The picture of a link preview in this language, and what stands on it. */ picture?: string; says?: string; /** All that the page says, in simple HTML made by the build: only the habits have it. */ text?: string }
/** By address: "/library", "/ar/library". */
export type Heads = Record<string, Head>;

const safe = (text: string): string => text.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

/** `url` is what was asked for, `site` the address of the site itself (siteAddress in share-link.ts). Any page that is not in `heads` stays as it is. */
export function withHead(html: string, url: string, heads: Heads, site?: string): string {
  const [asked = "", query = ""] = url.split("?");
  // "/library/" and "/en/library" are other ways to write "/library".
  const at = asked.toLowerCase().replace(/^\/en(?=\/|$)/, "").replace(/\/$/, "") || "/";
  const head = Object.hasOwn(heads, at) ? heads[at] : undefined;
  if (!head) return html;
  // At a shared line (?line=) the preview shows that line's own picture (withShareAddress in share-link.ts).
  const { title, about, share = title, text } = head, line = /(^|&)line=/.test(query);
  const put = (name: string, text?: string) => { if (text) html = html.replace(new RegExp(`(="${name}" content=")[^"]*`), (_, start: string) => start + safe(text)); };
  html = html.replace(/<html lang="[^"]*" dir="[^"]*">/, `<html lang="${head.lang}" dir="${head.dir}">`);
  if (title) html = html.replace(/<title>[^<]*/, () => `<title>${safe(title)}`);
  put("description", about);
  put("og:title", share);
  put("og:description", about);
  if (!line) { put("og:image", head.picture); put("og:image:alt", head.says); }
  // Under the waiting sign, where the scripts later draw the whole page (.told in index.html).
  if (text) html = html.replace('<main class="told"></main>', () => `<main class="told">${text}</main>`);
  if (!site) return html;
  const links = Object.entries(heads).filter(([, h]) => h.page === head.page).map(([to, h]) => `<link rel="alternate" hreflang="${h.lang}" href="${site}${to}" />`);
  links.push(`<link rel="alternate" hreflang="x-default" href="${site}/${head.page}" />`);
  // Whatever an app adds to a link (?fbclid=), this is the page's one address. Not at a shared line: some apps would go on to it and miss the line's picture.
  if (!line) links.push(`<link rel="canonical" href="${site}${at}" />`);
  return html.replace("</head>", `${links.join("")}</head>`);
}
