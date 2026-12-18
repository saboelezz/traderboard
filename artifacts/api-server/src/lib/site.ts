import fs from "node:fs";
import path from "node:path";
import express, { type Express } from "express";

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
    contactEmail: env["CONTACT_EMAIL"] ?? "",
  };
}

/** The page with the settings added. "<" is escaped so no setting can close the script early. */
export function withConfig(html: string, config: object): string {
  const script = `<script>window.__TB_CONFIG__=${JSON.stringify(config).replace(/</g, "\\u003c")}</script>`;
  return html.replace("</head>", `${script}</head>`);
}

export function serveSite(app: Express, dir: string | undefined) {
  if (!dir || !fs.existsSync(path.join(dir, "index.html"))) return false;
  const page = withConfig(fs.readFileSync(path.join(dir, "index.html"), "utf8"), siteConfig());

  app.use(express.static(dir, {
    index: false,
    setHeaders: (res, file) => {
      // Built files have their content in the name, so browsers may keep them; everything else is checked each time.
      if (file.includes(`${path.sep}assets${path.sep}`)) res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      else res.setHeader("Cache-Control", "no-cache");
    },
  }));
  // Every other address that is not the API is a page of the site.
  app.get(/^\/(?!api(\/|$)).*/, (_req, res) => {
    res.setHeader("Cache-Control", "no-cache");
    res.type("html").send(page);
  });
  return true;
}
