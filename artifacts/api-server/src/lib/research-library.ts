/**
 * The public research library: studies and books behind TraderBoard's habits and strategies, sorted into seven
 * streams. The list is built by scripts/research-library/build.mjs (core studies from
 * docs/RESEARCH_LIBRARY.md, the rest from Crossref with their DOI); this file only counts it.
 */

export type Stream = "strategies" | "biases" | "emotions" | "social" | "risk" | "markets" | "fixes";
export const STREAMS: Stream[] = ["strategies", "biases", "emotions", "social", "risk", "markets", "fixes"];

export interface LibraryItem {
  id: string;
  doi: string | null;
  /** For books without a DOI: their page at Open Library. */
  url?: string;
  title: string;
  authors: string[];
  more: boolean;
  year: number | null;
  venue: string | null;
  kind: "study" | "review" | "book";
  cited: number;
  stream: Stream;
  topic: string;
  market: "crypto" | "stocks" | "futures" | "lab" | "general";
  core: boolean;
  /** Core studies only: what it found, in one line. */
  found?: string;
  /** The TraderBoard habit this study supports, when there is one. */
  habit?: string;
  /** The strategies it speaks about (trader-behavior/src/lib/strategies.ts). */
  strategies?: string[];
}

export interface Library { built: string; source: string; items: LibraryItem[] }

const countBy = <T extends string | number>(items: LibraryItem[], key: (i: LibraryItem) => T) => {
  const m = new Map<T, number>();
  for (const i of items) m.set(key(i), (m.get(key(i)) ?? 0) + 1);
  return [...m].map(([k, n]) => ({ key: k, n })).sort((a, b) => b.n - a.n);
};

/** What the About page and the admin page show. */
export function libraryStats(lib: Library) {
  const items = lib.items;
  return {
    built: lib.built,
    source: lib.source,
    total: items.length,
    core: items.filter(i => i.core).length,
    withDoi: items.filter(i => i.doi).length,
    crypto: items.filter(i => i.market === "crypto").length,
    streams: STREAMS.map(s => ({
      key: s,
      n: items.filter(i => i.stream === s).length,
      topics: countBy(items.filter(i => i.stream === s), i => i.topic),
    })),
    kinds: countBy(items, i => i.kind),
    markets: countBy(items, i => i.market),
    decades: countBy(items.filter(i => i.year), i => Math.floor(i.year! / 10) * 10).sort((a, b) => Number(a.key) - Number(b.key)),
    habits: countBy(items.filter(i => i.habit), i => i.habit!),
    mostCited: [...items].sort((a, b) => b.cited - a.cited).slice(0, 10).map(i => ({ id: i.id, title: i.title, year: i.year, cited: i.cited, doi: i.doi })),
  };
}
