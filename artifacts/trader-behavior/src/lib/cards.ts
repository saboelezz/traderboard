import { hideTip } from "@/components/FollowTip";
import { OWN } from "@/lib/press";

export const isPhone = () => window.matchMedia("(max-width: 767px)").matches;

/** Rows that keep their other figures folded. A row with a `card-sub` or a page of its own (lib/press.ts) opens that instead. */
const FOLDS = ":is(tbody, tfoot) > tr:has(> .card-net):not([data-press], .card-full, :has(> .card-sub))";

/**
 * On a phone a table with `ref={cards} className="cards …"` is a list of small cards (index.css). There every figure
 * needs its heading beside it, so the headings are copied onto the cells, again whenever rows come or go. A row shows
 * its name and its result; a tap on it opens the other figures.
 */
export function cards(table: HTMLTableElement | null) {
  if (!table) return;
  const label = () => {
    const heads = [...(table.tHead?.rows[0]?.cells ?? [])].map(h => (h.textContent ?? "").replace(/ [↑↓]$/, ""));
    if (!heads.length) return;
    for (const part of [...table.tBodies, table.tFoot]) for (const row of part?.rows ?? []) {
      let at = 0;
      for (const cell of row.cells) { if (cell.colSpan === 1) cell.dataset.label = heads[at] ?? ""; at += cell.colSpan; }
    }
  };
  const own = (row: HTMLTableRowElement) => row.cells[0]?.querySelector<HTMLElement>("button[aria-expanded]");
  const folded = () => {
    if (isPhone()) for (const row of table.querySelectorAll<HTMLTableRowElement>(FOLDS)) {
      const button = own(row);
      row.setAttribute("aria-expanded", button?.getAttribute("aria-expanded") ?? row.getAttribute("aria-expanded") ?? "false");
      if (!button) row.tabIndex = 0;
    }
  };
  const turn = (e: Event) => {
    const at = e.target as Element, row = at.closest<HTMLTableRowElement>(FOLDS);
    if (!row || !isPhone() || at.closest(OWN)) return;
    // Before React hears of it: a row that leads somewhere with a mouse opens in its place here. One that is chosen is chosen as well.
    if (!row.hasAttribute("aria-selected")) e.stopPropagation();
    e.preventDefault();
    hideTip();
    const button = own(row);
    if (button) button.click(); else row.setAttribute("aria-expanded", String(row.getAttribute("aria-expanded") !== "true"));
  };
  const key = (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") turn(e); };
  table.addEventListener("click", turn);
  table.addEventListener("keydown", key);
  const all = () => { label(); folded(); };
  all();
  const watch = new MutationObserver(all);
  watch.observe(table, { childList: true, subtree: true });
  return () => { watch.disconnect(); table.removeEventListener("click", turn); table.removeEventListener("keydown", key); };
}

/** Opens a folded box from elsewhere on the page. */
export const unfold = (box: Element | null | undefined) => { box?.setAttribute("data-open", ""); box?.querySelector("[aria-expanded]")?.setAttribute("aria-expanded", "true"); };

/**
 * On a phone a box that is not the first thing to read starts closed, with only its heading:
 * `<section ref={fold} className="fold …">`, the heading first. A tap on the heading opens it. Wider screens show it all.
 */
export function fold(box: HTMLElement | null) {
  const head = box?.firstElementChild, name = head?.matches("h2, h3") ? head : head?.querySelector("h2, h3");
  if (!box || !head || !name || !isPhone()) return;
  name.setAttribute("role", "button");
  name.setAttribute("tabindex", "0");
  name.setAttribute("aria-expanded", "false");
  const turn = (e: Event) => {
    const at = e.target as Element;
    if (!head.contains(at) || at.closest(OWN)) return;
    e.preventDefault();
    name.setAttribute("aria-expanded", String(box.toggleAttribute("data-open")));
  };
  const key = (e: KeyboardEvent) => { if (e.target === name && (e.key === "Enter" || e.key === " ")) turn(e); };
  box.addEventListener("click", turn);
  box.addEventListener("keydown", key);
  return () => { box.removeEventListener("click", turn); box.removeEventListener("keydown", key); };
}
