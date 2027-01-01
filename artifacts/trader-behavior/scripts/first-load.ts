import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import type { Plugin } from "vite";

/**
 * What the build does (vite.config.ts) so that the first page is quickly there, also on a slow line. Nothing here changes what a page
 * says or does: without it the site works the same and only takes longer. The part in the browser is src/main.tsx and src/lib/ahead.ts.
 */

interface Chunk { type?: string; fileName: string; imports: string[]; isEntry: boolean; moduleIds: string[]; viteMetadata?: { importedCss: Set<string> } }
/** A file with all the files it cannot run without. */
const whole = (file: string, chunks: Record<string, Chunk>, seen = new Set<string>()): Set<string> => {
  if (!seen.has(file) && chunks[file]) { seen.add(file); chunks[file].imports.forEach(f => whole(f, chunks, seen)); }
  return seen;
};
/** Which parts of src/ are in it: "draw", "pages/Trades". */
const partsOf = (c: Chunk) => c.moduleIds.flatMap(id => /\/src\/([\w/-]+)\.tsx$/.exec(id.replace(/\\/g, "/"))?.[1] ?? []);
/** The files of the program itself, which every page needs: main.tsx and draw.tsx with all they load. */
const program = (chunks: Record<string, Chunk>) => new Set(Object.values(chunks).filter(c => c.isEntry || partsOf(c).includes("draw")).flatMap(c => [...whole(c.fileName, chunks)]));

/**
 * Files that are needed together are asked for together. The page (index.html) names the files of the program, so they start to load with
 * its first line; and lib/ahead.ts gets a list of the files behind each page of the site, in place of __PAGE_FILES__.
 */
export function together(): Plugin {
  return {
    name: "together", apply: "build",
    renderChunk(code, _chunk, _options, { chunks }) {
      if (!code.includes("__PAGE_FILES__")) return null;
      const known = program(chunks), files: string[] = [], number = (f: string) => (files.includes(f) ? files.indexOf(f) : files.push(f) - 1);
      const pages = Object.values(chunks as Record<string, Chunk>).flatMap(c => partsOf(c).filter(p => /^(Members$|pages\/|lite\/Lite)/.test(p)).map(p => [p, [...whole(c.fileName, chunks)].filter(f => !known.has(f)).map(number)]));
      return { code: code.replace("__PAGE_FILES__", () => JSON.stringify({ files, pages: Object.fromEntries(pages) })), map: null };
    },
    transformIndexHtml: {
      order: "post",
      handler(html, { bundle }) {
        const chunks = Object.fromEntries(Object.entries(bundle ?? {}).filter(([, f]) => f.type === "chunk")) as unknown as Record<string, Chunk>;
        const files = [...program(chunks)].filter(f => !html.includes(f)), looks = files.flatMap(f => [...(chunks[f].viteMetadata?.importedCss ?? [])]);
        const tags = [...looks.map(f => ({ rel: "preload", as: "style", href: `/${f}` })), ...files.map(f => ({ rel: "modulepreload", href: `/${f}` }))]
          .map(attrs => ({ tag: "link", attrs: { ...attrs, crossorigin: true }, injectTo: "head" as const }));
        // Our notes in the page stay here.
        return { html: html.replace(/\s*(<!--[\s\S]*?-->|\/\*[\s\S]*?\*\/)/g, ""), tags };
      },
    },
  };
}

/**
 * Other people's code in two files of its own, apart from ours: what every page stands on, and the charts. A new version of the site leaves
 * them as they are, so whoever has been here before does not download them again.
 */
const BASE = /^(react|react-dom|scheduler|wouter|regexparam|use-sync-external-store|@tanstack\/[\w-]+|@clerk\/[\w-]+|clsx|tailwind-merge|class-variance-authority|@radix-ui\/react-(slot|compose-refs))$/;
export function libraryFile(id: string): string | undefined {
  const name = /.*\/node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(id.replace(/\\/g, "/"))?.[1];
  if (id.includes("commonjsHelpers") || (name && BASE.test(name))) return "base";
  return name === "recharts" ? "charts" : undefined;
}

/**
 * The sentences that the first pages of a visitor can say, for lib/words/<language>.ts?front (loadLang in lib/say.ts): every line of the
 * phrases file whose English stands somewhere in the code of these pages. All other pages wait for the whole file, except the habits:
 * many come to them from a search, so they add only the lines that they alone say (?habits, loadHabitWords).
 */
const FRONT = ["App.tsx", "pages/Landing.tsx", "pages/WhatYouGet.tsx"], HABITS = ["pages/Habits.tsx"];
export function frontWords(src: string): Plugin {
  let first: Set<string> | undefined, habits: Set<string> | undefined;
  const fileOf = (from: string, name: string) => {
    const base = name.startsWith("@/") ? join(src, name.slice(2)) : name.startsWith(".") ? resolve(dirname(from), name) : null;
    return base && [base, `${base}.ts`, `${base}.tsx`].find(f => /\.tsx?$/.test(f) && existsSync(f) && statSync(f).isFile());
  };
  /** Everything between quotes in these files and in all they load. */
  const collect = (pages: string[]) => {
    const words = new Set<string>(), left = pages.map(f => join(src, f)), seen = new Set(left);
    for (const file of left) {
      const text = readFileSync(file, "utf8").replace(/\\u([0-9a-f]{4})/gi, (_, code: string) => String.fromCharCode(parseInt(code, 16)));
      for (const line of text.split("\n")) for (const quote of ['"', "'", "`"]) for (const piece of line.replaceAll(`\\${quote}`, "\0").split(quote)) words.add(piece.replaceAll("\0", quote));
      // App.tsx loads the other pages when they are opened, and they bring their own words.
      const loads = file === join(src, "App.tsx") ? /\bfrom\s+["']([^"']+)["']/g : /(?:\bfrom\s+|\bimport\s*\(?\s*)["']([^"']+)["']/g;
      for (const [, name] of text.matchAll(loads)) { const to = fileOf(file, name); if (to && !seen.has(to)) { seen.add(to); left.push(to); } }
    }
    return words;
  };
  return {
    name: "front-words", apply: "build", enforce: "pre",
    load(id) {
      const [, lang, part] = /\/lib\/words\/(\w+)\.ts\?(front|habits)$/.exec(id.replace(/\\/g, "/")) ?? [];
      if (!lang) return null;
      const front = (first ??= collect(FRONT)), known = part === "front" ? front : (habits ??= new Set([...collect(HABITS)].filter(text => !front.has(text)))), full = readFileSync(join(src, "lib/words", `${lang}.ts`), "utf8");
      const lines = readFileSync(join(src, "lib/phrases", `${lang}.ts`), "utf8").split(/\r?\n/).filter(line => { const key = /^\s*("(?:[^"\\]|\\.)*"):/.exec(line)?.[1]; return key && known.has(JSON.parse(key)); });
      return `export const phrases = {\n${lines.join("\n")}\n};\n${part === "habits" ? "" : full.split("\n").filter(line => /^export .*\bshared\b/.test(line)).join("\n")}\n`;
    },
  };
}
