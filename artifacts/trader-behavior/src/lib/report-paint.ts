/**
 * A report drawn on a canvas, for the PDF, the picture to share and the chart in a Word file. The browser shapes and
 * orders the letters itself, so Arabic, Chinese and Korean come out as they do on the page.
 */
import { INK, isNumber, joined, lacks, legend, shown, squeeze, type Doc, type DocTable, type DocUnit } from "./report-files.ts";
import { say } from "./say.ts";

const A4 = [794, 1123], EDGE = 44, SHARP = 2;
type Ink = { size?: number; weight?: number; colour?: string };
/** Draws from the reading side: x is counted from the right in Arabic. */
class Brush {
  constructor(readonly c: CanvasRenderingContext2D, readonly w: number, readonly rtl: boolean, readonly font: string) {}
  set(o: Ink) { this.c.font = `${o.weight ?? 400} ${o.size ?? 12}px ${this.font}`; this.c.fillStyle = o.colour ?? INK.text; this.c.direction = this.rtl ? "rtl" : "ltr"; this.c.textBaseline = "alphabetic"; }
  wide(s: string, o: Ink) { this.set(o); return this.c.measureText(s).width; }
  /** Cut with dots when it does not fit. */
  text(s: string, x: number, y: number, o: Ink & { max?: number; end?: boolean } = {}) {
    this.set(o);
    if (o.max && this.c.measureText(s).width > o.max) { while (s.length > 1 && this.c.measureText(s + "…").width > o.max) s = s.slice(0, -1); s = s.trimEnd() + "…"; }
    this.c.textAlign = o.end ? "end" : "start";
    this.c.fillText(s, this.rtl ? this.w - x : x, y);
  }
  lines(s: string, max: number, o: Ink): string[] {
    this.set(o);
    const out: string[] = [];
    let line = "";
    // Chinese has no spaces to break at.
    for (const word of s.match(/[\u3000-\u9fff\uff00-\uffef]|[^\s\u3000-\u9fff\uff00-\uffef]+\s*|\s+/g) ?? []) {
      if (line && this.c.measureText((line + word).trimEnd()).width > max) { out.push(line.trimEnd()); line = word.trimStart(); } else line += word;
    }
    return line.trim() ? [...out, line.trimEnd()] : out;
  }
  box(x: number, y: number, w: number, h: number, colour: string, round = 0) {
    this.c.fillStyle = colour; this.c.beginPath(); this.c.roundRect(this.rtl ? this.w - x - w : x, y, w, h, round); this.c.fill();
  }
}

/** Bars over time, left to right in every language. */
function drawChart(b: Brush, d: Doc, x: number, y: number, w: number, h: number) {
  const ps = d.chart.points, c = b.c, vs = ps.map(p => p.v ?? 0), top = Math.max(0, ...vs), low = Math.min(0, ...vs), span = (top - low || 1) * 1.06;
  const left = (b.rtl ? b.w - x - w : x) + 58, room = w - 58, step = room / Math.max(1, ps.length), foot = 20, tall = h - foot, at = (v: number) => y + ((top * 1.03 - v) / span) * tall;
  b.set({ size: 10, colour: INK.soft }); c.direction = "ltr"; c.textAlign = "right";
  for (const v of [...new Set([top, 0, low])].filter(v => !v || Math.abs(at(v) - at(0)) > 14)) {
    const s = shown(d, d.chart.unit, v);
    c.strokeStyle = v ? INK.line : INK.soft; c.lineWidth = 1; c.beginPath(); c.moveTo(left, at(v)); c.lineTo(left + room, at(v)); c.stroke();
    c.fillStyle = s.tone > 0 ? INK.up : s.tone < 0 ? INK.down : INK.soft; c.fillText(s.text, left - 8, at(v) + 3.5);
  }
  const every = Math.max(1, Math.ceil(ps.length / Math.floor(room / 74)));
  ps.forEach((p, i) => {
    const v = p.v ?? 0, a = Math.min(at(v), at(0)), tallBar = Math.max(v ? 1.5 : 0, Math.abs(at(v) - at(0)));
    c.fillStyle = d.chart.unit !== "money" ? INK.other : v < 0 ? INK.down : INK.up;
    c.beginPath(); c.roundRect(left + i * step + step * 0.14, a, step * 0.72, tallBar, Math.min(3, step * 0.2, tallBar / 2)); c.fill();
    if (i % every === 0) { c.fillStyle = INK.soft; c.textAlign = "left"; c.direction = b.rtl ? "rtl" : "ltr"; c.fillText(p.short, left + i * step + step * 0.14, y + h - 4); c.direction = "ltr"; }
  });
}

export interface Paper { width: number; height: number | null; font: string; logo: HTMLImageElement; brief?: boolean }
/** Draws the whole report. `sheet` gives the canvas for each page; without a height it is one long page. Returns where it ended. */
function draw(d: Doc, paper: Paper, sheet: () => CanvasRenderingContext2D): { pages: number; end: number } {
  const { width: W, height: H } = paper, room = W - 2 * EDGE, rtl = d.dir === "rtl", tone = (t: number, usual = INK.text) => (t > 0 ? INK.up : t < 0 ? INK.down : usual);
  let b!: Brush, y = 0, pages = 0;
  const open = () => { b = new Brush(sheet(), W, rtl, paper.font); pages++; y = EDGE; };
  const need = (h: number) => { if (H && y + h > H - EDGE) { open(); return true; } return false; };
  open();
  const logoW = paper.logo.width ? 150 : 0, logoH = logoW * 34 / 202;
  b.c.drawImage(paper.logo, rtl ? EDGE : W - EDGE - logoW, y, logoW, logoH);
  b.text(d.title, EDGE, y + 21, { size: 25, weight: 700, colour: INK.navy, max: room - logoW - 20 });
  b.text(d.period, EDGE, y + 43, { size: 13.5, weight: 600, max: room });
  y += 60;
  const { top, end: rest } = lacks(d);
  for (const s of [...d.scope, legend(d), ...top]) for (const l of b.lines(s, room, { size: 11 })) { b.text(l, EDGE, y, { size: 11, colour: INK.soft }); y += 16; }
  b.box(EDGE, y - 4, room, 2.5, INK.navy); y += 14;

  const cols = 4, gap = 8, cw = (room - gap * (cols - 1)) / cols, ch = d.figures.some(f => f.before != null) ? 66 : 50;
  for (let i = 0; i < d.figures.length; i += cols) {
    d.figures.slice(i, i + cols).forEach((f, n) => {
      const x = EDGE + n * (cw + gap), s = shown(d, f.unit, f.v);
      b.box(x, y, cw, ch, INK.pale, 7);
      b.text(f.name, x + 11, y + 18, { size: 11, colour: INK.soft, max: cw - 22 });
      b.text(s.text, x + 11, y + 40, { size: 19, weight: 700, colour: tone(s.tone), max: cw - 22 });
      if (f.before != null) { const p = shown(d, f.unit, f.before), label = `${say("Before")}: `; b.text(label, x + 11, y + 57, { size: 10.5, colour: INK.soft }); b.text(p.text, x + 11 + b.wide(label, { size: 10.5 }), y + 57, { size: 10.5, weight: 600, colour: tone(p.tone, INK.soft) }); }
    });
    y += ch + gap;
  }
  const heading = (t: string, keep: number) => { need(30 + keep); y += 14; b.text(t, EDGE, y + 8, { size: 15, weight: 700, colour: INK.navy, max: room }); y += 22; };
  if (d.words.length) {
    heading(say("In short"), 20);
    for (const w of d.words) b.lines(w, room - 14, { size: 12.5 }).forEach((l, n) => { need(19); if (!n) b.box(EDGE + 1, y + 1.5, 4, 4, INK.navy, 2); b.text(l, EDGE + 14, y + 8, { size: 12.5 }); y += 19; });
  }
  if (d.chart.points.length && !(d.hide && d.chart.unit === "money")) { heading(d.chart.title, 200); drawChart(b, d, EDGE, y, room, 190); y += 200; }

  const table = (t: DocTable) => {
    const size = t.cols.length > 8 ? 10 : 11.5, ROW = size * 1.95, pad = 7, all = [...t.rows, ...(t.total ? [{ cells: t.total, sub: false }] : [])];
    const text = (u: DocUnit, v: DocTable["rows"][number]["cells"][number]) => shown(d, u, v);
    const natural = t.cols.map((c, i) => Math.max(b.wide(c.name, { size, weight: 600 }), ...all.slice(0, 250).map(r => b.wide(text(c.unit, r.cells[i]).text, { size, weight: 600 }) + (r.sub && !i ? 14 : 0))) + pad * 2);
    const sum = natural.reduce((a, x) => a + x, 0), soft = t.cols.map((c, i) => (c.unit === "text" ? natural[i] : 0)), softSum = soft.reduce((a, x) => a + x, 0) || 1;
    // Names give way or take what is left; numbers are never cut unless there are no names at all.
    const widths = natural.map((w, i) => (sum > room && softSum > 1 ? Math.max(soft[i] ? 34 : w, w - (soft[i] / softSum) * (sum - room)) : w + (softSum > 1 ? (soft[i] / softSum) * (room - sum) : (room - sum) / t.cols.length)));
    const head = () => { b.box(EDGE, y, room, ROW + 3, INK.navy, 4); let x = EDGE; t.cols.forEach((c, i) => { const end = isNumber(c.unit); b.text(c.name, end ? x + widths[i] - pad : x + pad, y + ROW * 0.72, { size, weight: 600, colour: "#ffffff", end, max: widths[i] - pad * 1.4 }); x += widths[i]; }); y += ROW + 3; };
    heading(t.title, ROW * (all.length < 9 ? all.length + 1.5 : 4)); head();
    all.forEach((r, n) => {
      const last = !!t.total && n === all.length - 1;
      if (need(ROW * (t.total && n === all.length - 2 ? 2 : 1) + 2)) head();
      if (last) b.box(EDGE, y, room, ROW, INK.pale);
      let x = EDGE;
      t.cols.forEach((c, i) => { const s = text(c.unit, r.cells[i]), end = isNumber(c.unit), inset = r.sub && !i ? 14 : 0; b.text(s.text, end ? x + widths[i] - pad : x + pad + inset, y + ROW * 0.68, { size: r.sub ? size - 0.7 : size, weight: last ? 700 : 400, colour: tone(s.tone, r.sub ? INK.soft : INK.text), end, max: widths[i] - pad - inset }); x += widths[i]; });
      y += ROW; b.box(EDGE, y - 0.5, room, 0.7, INK.line);
    });
    if (t.note) { need(20); y += 6; b.text(t.note, EDGE, y + 9, { size: 10.5, colour: INK.soft, max: room }); y += 14; }
    y += 6;
  };
  if (!paper.brief) {
    d.tables.filter(t => t.rows.length).forEach(table);
    if (rest.length) heading(say("What this report does not include"), 20);
    for (const m of rest) for (const l of b.lines(m, room, { size: 11 })) { need(17); b.text(l, EDGE, y + 6, { size: 11, colour: INK.soft }); y += 17; }
  }
  y += 14;
  if (!H) b.text(`${d.foot} · ${d.made}`, EDGE, y + 4, { size: 10.5, colour: INK.soft, max: room });
  return { pages, end: Math.ceil(y + EDGE * 0.7) };
}

async function paperFor(d: Doc, wide: boolean): Promise<Paper> {
  const font = getComputedStyle(document.body).fontFamily, sample = [d.title, d.period, ...d.words, ...d.figures.map(f => f.name), ...d.tables.flatMap(t => [t.title, ...t.cols.map(c => c.name)]), "0123456789"].join(" ");
  // Letters the page has not shown yet are only fetched when asked for.
  await Promise.all([400, 600, 700].map(w => document.fonts.load(`${w} 14px ${font}`, sample).catch(() => [])));
  const logo = new Image(202, 34);
  logo.src = `data:image/svg+xml,${encodeURIComponent(d.logo)}`;
  await logo.decode().catch(() => { logo.width = 0; });
  return { width: wide ? A4[1] : A4[0], height: wide ? A4[0] : A4[1], font, logo };
}
const canvas = (w: number, h: number): CanvasRenderingContext2D => {
  const el = document.createElement("canvas");
  el.width = Math.round(w * SHARP); el.height = Math.round(h * SHARP);
  const c = el.getContext("2d", { alpha: false, willReadFrequently: true })!;
  c.scale(SHARP, SHARP); c.fillStyle = "#fff"; c.fillRect(0, 0, w, h);
  return c;
};
const png = async (c: CanvasRenderingContext2D) => new Uint8Array(await (await new Promise<Blob>((ok, no) => c.canvas.toBlob(b => (b ? ok(b) : no(new Error("no picture"))), "image/png"))).arrayBuffer());

/** The main figures, the words and the chart as one picture. */
export async function toPicture(d: Doc): Promise<Uint8Array> {
  const paper = { ...await paperFor(d, false), height: null, brief: true }, { end } = draw(d, paper, () => canvas(paper.width, 40));
  const real = canvas(paper.width, end);
  draw(d, paper, () => real);
  return png(real);
}
export async function chartPicture(d: Doc): Promise<{ png: Uint8Array; w: number; h: number } | null> {
  if (!d.chart.points.length || (d.hide && d.chart.unit === "money")) return null;
  const { font } = await paperFor(d, false), c = canvas(720, 220);
  drawChart(new Brush(c, 720, d.dir === "rtl", font), d, 4, 8, 708, 206);
  return { png: await png(c), w: 720, h: 220 };
}

/** One A4 page after another, each packed without loss, so small letters stay sharp. */
export async function toPdf(d: Doc, progress?: (page: number) => void): Promise<Uint8Array> {
  const paper = await paperFor(d, d.tables.some(t => t.cols.length > 8)), W = paper.width, H = paper.height!;
  const scrap = canvas(W, 40), { pages } = draw(d, paper, () => scrap); // to know how many there are
  const objects: Uint8Array[] = [], text = (s: string) => new TextEncoder().encode(s);
  // A few pages at a time: a page is 14 MB before it is packed.
  let few: CanvasRenderingContext2D[] = [];
  for (let i = 0; i < pages; i++) {
    progress?.(i + 1);
    if (i % 6 === 0) { let n = 0; few = []; draw(d, paper, () => { const mine = n >= i && n < i + 6; n++; if (!mine) return scrap; const c = canvas(W, H); few.push(c); return c; }); }
    const c = few[i % 6], b = new Brush(c, W, d.dir === "rtl", paper.font);
    b.text(`${d.foot} · ${d.made}`, EDGE, H - 20, { size: 9.5, colour: INK.soft, max: W - 2 * EDGE - 90 });
    b.text(say("Page {n} of {all}", { n: i + 1, all: pages }), W - EDGE, H - 20, { size: 9.5, colour: INK.soft, end: true });
    const { width, height } = c.canvas, rgba = c.getImageData(0, 0, width, height).data, rgb = new Uint8Array(width * height * 3);
    for (let from = 0, to = 0; from < rgba.length; from += 4) { rgb[to++] = rgba[from]; rgb[to++] = rgba[from + 1]; rgb[to++] = rgba[from + 2]; }
    const small = await squeeze(rgb, "deflate"), pw = (W * 0.75).toFixed(2), ph = (H * 0.75).toFixed(2), show = `q ${pw} 0 0 ${ph} 0 0 cm /P Do Q`, id = 4 + i * 3;
    objects.push(
      text(`${id} 0 obj\n<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${pw} ${ph}]/Resources<</XObject<</P ${id + 2} 0 R>>>>/Contents ${id + 1} 0 R>>\nendobj\n`),
      text(`${id + 1} 0 obj\n<</Length ${show.length}>>\nstream\n${show}\nendstream\nendobj\n`),
      joined([text(`${id + 2} 0 obj\n<</Type/XObject/Subtype/Image/Width ${width}/Height ${height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/FlateDecode/Length ${small.length}>>\nstream\n`), small, text("\nendstream\nendobj\n")]),
    );
    c.canvas.width = 0; // gives the memory back
    await new Promise(r => setTimeout(r));
  }
  const title = [...`${d.title} ${d.period}`].flatMap(ch => { const out: string[] = []; for (let i = 0; i < ch.length; i++) out.push(ch.charCodeAt(i).toString(16).padStart(4, "0")); return out; }).join("");
  const parts = [text("%PDF-1.5\n%\u00e2\u00e3\n"),
    text("1 0 obj\n<</Type/Catalog/Pages 2 0 R/ViewerPreferences<</DisplayDocTitle true>>>>\nendobj\n"),
    text(`2 0 obj\n<</Type/Pages/Count ${pages}/Kids[${Array.from({ length: pages }, (_, i) => `${4 + i * 3} 0 R`).join(" ")}]>>\nendobj\n`),
    text(`3 0 obj\n<</Title<feff${title}>/Producer(TraderBoard)>>\nendobj\n`), ...objects];
  const at: number[] = [];
  let sum = 0;
  parts.forEach((p, i) => { if (i) at.push(sum); sum += p.length; });
  parts.push(text(`xref\n0 ${at.length + 1}\n0000000000 65535 f \n${at.map(n => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<</Size ${at.length + 1}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${sum}\n%%EOF`));
  return joined(parts);
}
