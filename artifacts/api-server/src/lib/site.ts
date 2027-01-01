import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { brotliCompress, constants, gzip } from "node:zlib";
import express, { type Express } from "express";
import { withHead, type Heads } from "./page-head.ts";
import { bannerOf, siteAddress, withShareAddress } from "./share-link.ts";

/**
 * Serves the built website from this same server, so one program on one address runs everything.
 * Settings the browser needs (the sign-in key) are added to the page when it is sent, so the same
 * build works on any host: nothing is baked in at build time.
 */

/** Clerk only supports the proxy with live keys; test keys talk to Clerk directly. */
export function clerkProxyOn(env = process.env) {
  return env["NODE_ENV"] === "production" && !!env["CLERK_SECRET_KEY"] && env["CLERK_PROXY"] !== "off"
    && (env["CLERK_PUBLISHABLE_KEY"] ?? "").startsWith("pk_live_");
}

/** What the browser reads as window.__TB_CONFIG__ (trader-behavior/src/lib/runtime-config.ts). */
export function siteConfig(env = process.env) {
  return {
    clerkPublishableKey: env["CLERK_PUBLISHABLE_KEY"] ?? "",
    // Sign-in runs through this site's own address (middlewares/clerkProxyMiddleware.ts), so no DNS records are needed.
    clerkProxy: clerkProxyOn(env),
    // Whether the Contact page can send (api-python/traderboard/contact.py). Where to is not for the browser. On someone's own computer the letters go into the log.
    contact: !!env["CONTACT_EMAIL"] && (!!(env["SMTP_USER"] && env["SMTP_PASSWORD"]) || /^localhost(:|$)/.test(env["DOMAIN"] ?? "")),
  };
}

/** The page with the settings added. "<" is escaped so no setting can close the script early. */
export function withConfig(html: string, config: object): string {
  const script = `<script>window.__TB_CONFIG__=${JSON.stringify(config).replace(/</g, "\\u003c")}</script>`;
  return html.replace("</head>", `${script}</head>`);
}

/** A file of the built site, read again whenever it changes, so a rebuild never leaves the page naming script files that are gone. */
function current<T>(file: string, made: (text: string) => T, none: T): () => T {
  let value = none;
  let stamp = -1;
  const read = () => {
    try {
      const at = fs.statSync(file).mtimeMs;
      if (at !== stamp) { value = made(fs.readFileSync(file, "utf8")); stamp = at; }
    } catch { /* mid-rebuild: keep the last good one */ }
    return value;
  };
  read();
  return read;
}

export function serveSite(app: Express, dir: string | undefined) {
  if (!dir || !fs.existsSync(path.join(dir, "index.html"))) return false;
  const page = current(path.join(dir, "index.html"), html => withConfig(html, siteConfig()), "");
  const heads = current<Heads>(path.join(dir, "heads.json"), text => JSON.parse(text), {});

  // Scripts and styles go out compressed, about a third of the size: it matters most on a phone.
  // Each is compressed once and kept, since a built file never changes under the same name.
  const packed = new Map<string, Promise<Buffer>>();
  app.get(/^\/files\/[\w.-]+\.(js|css)$/, (req, res, next) => {
    res.vary("Accept-Encoding");
    if (!req.acceptsEncodings("gzip")) { next(); return; }
    const name = path.basename(req.path);
    let body = packed.get(name);
    if (!body) {
      body = fs.promises.readFile(path.join(dir, "files", name)).then(b => promisify(gzip)(b));
      packed.set(name, body);
    }
    body.then(b => {
      res.set({ "Content-Encoding": "gzip", "Cache-Control": "public, max-age=31536000, immutable" });
      res.type(path.extname(name)).send(b);
    }, () => { packed.delete(name); next(); });
  });

  app.use(express.static(dir, {
    index: false,
    setHeaders: (res, file) => {
      // Built files have their content in the name, so browsers may keep them; everything else is checked each time.
      if (file.includes(`${path.sep}files${path.sep}`)) res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      else res.setHeader("Cache-Control", "no-cache");
    },
  }));
  // A missing built file (an old script name, say) is "not found". Sending the page instead
  // would make the browser run a page as a script and show nothing.
  app.get(/^\/files\//, (_req, res) => { res.status(404).type("text").send("Not found"); });
  // Every other address that is not the API is a page of the site. Browsers ask for it on every visit, so to them it goes out compressed
  // too, a third less. They say "br". Small apps that preview a link may say nothing, and then the server in front says "gzip" for them
  // (api-python/traderboard/old_server.py), so that is no sign that they can read it.
  app.get(/^\/(?!api(\/|$)).*/, async (req, res) => {
    const host = req.get("host");
    const html = withShareAddress(withHead(page(), req.url, heads(), siteAddress(host)), host, bannerOf(dir, req.query["line"]));
    res.vary("Accept-Encoding");
    res.set("Cache-Control", "no-cache").type("html");
    if (!req.acceptsEncodings("br")) { res.send(html); return; }
    const body = await promisify(brotliCompress)(html, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } });
    res.set("Content-Encoding", "br").send(body);
  });
  return true;
}
