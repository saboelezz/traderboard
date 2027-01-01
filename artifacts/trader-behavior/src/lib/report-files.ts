/**
 * A report as a file: Excel, Word, a web page, CSV, or text to paste. All of them, and the pictures drawn in
 * report-paint.ts, are written from one description (Doc), so they always say the same. Nothing leaves the browser.
 */
import { withMinus } from "./currency.ts";
import { say, spanText, when } from "./say.ts";

export type DocUnit = "money" | "pct" | "count" | "ratio" | "time" | "text" | "day" | "moment" | "price" | "size";
export type Cell = string | number | null;
export interface DocCol { name: string; unit: DocUnit }
export interface DocTable { title: string; cols: DocCol[]; rows: { cells: Cell[]; sub?: boolean }[]; total?: Cell[]; note?: string }
export interface Doc {
  title: string; period: string; made: string; file: string; lang: string; dir: "ltr" | "rtl";
  /** "USD": signs such as the riyal's are missing from most fonts outside the site. */
  currency: string; dec: number;
  /** Amounts are left out, for a report others will see. */
  hide: boolean;
  scope: string[];
  figures: { name: string; unit: DocUnit; v: number | null; before?: number | null }[];
  words: string[];
  chart: { title: string; unit: DocUnit; points: { name: string; short: string; v: number | null }[] };
  tables: DocTable[]; missing: string[]; foot: string; logo: string;
}

const DOTS = "•••", NONE = "–";
const PAIRS = { green: { up: "#0b7a53", down: "#b42318", other: "#3366b8", excelUp: "[Color10]", excelDown: "[Red]" }, blue: { up: "#0956ae", down: "#ab4107", other: "#5d6679", excelUp: "[Color23]", excelDown: "[Color53]" } };
export const INK = { text: "#1b2333", soft: "#5d6679", line: "#d9dee8", navy: "#0f1c37", pale: "#f3f5f9", ...PAIRS.green };
/** Gains and losses in the pair of colours chosen on the site (lib/theme-context.tsx). Excel knows its colours by number. */
export const paintGains = (pair: keyof typeof PAIRS) => { Object.assign(INK, PAIRS[pair]); };
const grouped = (n: number, dec: number) => n.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
const signed = (u: DocUnit) => u === "money";
/** The size of a trade goes with the amounts: with both prices it would give them away. */
const veiled = (d: Pick<Doc, "hide">, u: DocUnit) => d.hide && (u === "money" || u === "size");
/** A cell as people read it. A loss has a minus and its colour, as everywhere on the site. */
export function shown(d: Pick<Doc, "hide" | "dec">, unit: DocUnit, v: Cell | undefined): { text: string; tone: -1 | 0 | 1 } {
  if (v == null || v === "") return { text: NONE, tone: 0 };
  if (typeof v === "string") return { text: unit === "day" || unit === "moment" ? when(unit === "day" && v.length === 10 ? `${v}T12:00:00` : v, { day: "numeric", month: "short", year: "numeric", ...(unit === "moment" && { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) }) : v, tone: 0 };
  if (veiled(d, unit)) return { text: DOTS, tone: 0 };
  if (signed(unit)) { const text = grouped(Math.abs(v), d.dec); return { text: withMinus(v, text), tone: text === grouped(0, d.dec) ? 0 : v > 0 ? 1 : -1 }; }
  if (unit === "pct") return { text: `${Math.round(v * 100)}%`, tone: 0 };
  if (unit === "ratio") return { text: v.toFixed(2), tone: 0 };
  if (unit === "time") return { text: spanText(v), tone: 0 };
  if (unit === "price" || unit === "size") return { text: v.toLocaleString("en-US", { maximumSignificantDigits: 8 }), tone: 0 };
  return { text: grouped(Math.round(v), 0), tone: 0 };
}
export const isNumber = (u: DocUnit) => u !== "text" && u !== "day" && u !== "moment";
export const legend = (d: Doc) => (d.hide ? say("Amounts are hidden.") : say("Amounts in {currency}. A minus is money lost.", { currency: d.currency }));
const esc = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const bytes = (s: string) => new TextEncoder().encode(s);

// ---- A ZIP file, which is what Excel and Word files are inside ----

let crcs: Uint32Array | null = null;
function crc32(b: Uint8Array): number {
  crcs ??= Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = crcs[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
export async function squeeze(b: Uint8Array, how: "deflate" | "deflate-raw"): Promise<Uint8Array> {
  return new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(new CompressionStream(how))).arrayBuffer());
}
export async function zip(files: [name: string, body: string | Uint8Array][]): Promise<Uint8Array> {
  const parts: Uint8Array[] = [], index: Uint8Array[] = [];
  let at = 0;
  const head = (size: number, put: (v: DataView) => void) => { const v = new DataView(new ArrayBuffer(size)); put(v); return new Uint8Array(v.buffer); };
  for (const [name, body] of files) {
    const raw = typeof body === "string" ? bytes(body) : body, small = await squeeze(raw, "deflate-raw"), n = bytes(name), crc = crc32(raw);
    const same = (v: DataView, o: number) => { v.setUint16(o, 20, true); v.setUint16(o + 2, 0x0800, true); v.setUint16(o + 4, 8, true); v.setUint16(o + 6, 0, true); v.setUint16(o + 8, 0x5a21, true); v.setUint32(o + 10, crc, true); v.setUint32(o + 14, small.length, true); v.setUint32(o + 18, raw.length, true); v.setUint16(o + 22, n.length, true); };
    const local = head(30, v => { v.setUint32(0, 0x04034b50, true); same(v, 4); });
    index.push(head(46, v => { v.setUint32(0, 0x02014b50, true); v.setUint16(4, 20, true); same(v, 6); v.setUint32(42, at, true); }), n);
    parts.push(local, n, small);
    at += local.length + n.length + small.length;
  }
  const size = index.reduce((a, p) => a + p.length, 0);
  const end = head(22, v => { v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); v.setUint32(12, size, true); v.setUint32(16, at, true); });
  return joined([...parts, ...index, end]);
}
export function joined(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const types = (defaults: [string, string][], parts: [string, string][]) => `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">${[["rels", "application/vnd.openxmlformats-package.relationships+xml"], ["xml", "application/xml"], ...defaults].map(([e, t]) => `<Default Extension="${e}" ContentType="${t}"/>`).join("")}${parts.map(([p, t]) => `<Override PartName="/${p}" ContentType="${t}"/>`).join("")}</Types>`;
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const rels = (list: [id: string, kind: string, target: string][]) => `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id, kind, target]) => `<Relationship Id="${id}" Type="${REL}/${kind}" Target="${target}"/>`).join("")}</Relationships>`;

// ---- Excel ----

const letter = (n: number): string => (n < 26 ? "" : letter(Math.floor(n / 26) - 1)) + String.fromCharCode(65 + (n % 26));
/** A day or a moment as Excel counts them, in the customer's own time. */
export const serial = (iso: string): number => { const t = Date.parse(iso.length === 10 ? `${iso}T00:00:00` : iso); return (t - new Date(t).getTimezoneOffset() * 60_000) / 86_400_000 + 25_569; };
type Look = "plain" | "title" | "soft" | "head" | "headEnd" | "bold" | "sub" | "total" | "wrap";

/** Real numbers and dates, so sums, filters and pivot tables work, with a chart Excel itself draws. */
export async function toExcel(d: Doc): Promise<Uint8Array> {
  const styles: string[] = [], keys = new Map<string, number>();
  const digits = d.dec ? "." + "0".repeat(d.dec) : "", least = 0.5 / 10 ** d.dec;
  const money = `${INK.excelUp}[>=${least}]#,##0${digits};${INK.excelDown}[<=-${least}]-#,##0${digits};0${digits}`;
  const formats: Record<DocUnit, string> = { money, pct: "0%", count: "#,##0", ratio: "0.00", time: "[h]:mm", text: "General", day: "yyyy-mm-dd", moment: "yyyy-mm-dd hh:mm", price: "#,##0.########", size: "#,##0.########" };
  const ids = Object.keys(formats) as DocUnit[];
  const style = (look: Look, unit: DocUnit = "text"): number => {
    const key = `${look}|${unit}`, had = keys.get(key);
    if (had != null) return had;
    const font = { plain: 0, title: 1, soft: 2, head: 3, headEnd: 3, bold: 4, sub: 2, total: 4, wrap: 0 }[look], fill = look === "head" || look === "headEnd" ? 2 : look === "total" ? 3 : 0;
    const side = isNumber(unit) || unit === "day" || unit === "moment" || look === "headEnd" ? "right" : d.dir === "rtl" ? "right" : "left";
    styles.push(`<xf numFmtId="${unit === "text" ? 0 : 164 + ids.indexOf(unit)}" fontId="${font}" fillId="${fill}" borderId="${look === "plain" || look === "sub" ? 1 : 0}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${side}" vertical="${look === "wrap" ? "top" : "center"}"${look === "wrap" ? ' wrapText="1"' : ""}${look === "sub" && unit === "text" ? ' indent="2"' : ""}${unit === "text" && d.dir === "rtl" ? ' readingOrder="2"' : ""}/></xf>`);
    keys.set(key, styles.length - 1);
    return styles.length - 1;
  };
  style("wrap"); // the first is Excel's own usual one
  const cell = (row: number, col: number, v: Cell | undefined, unit: DocUnit, look: Look): string => {
    const at = `${letter(col)}${row}`;
    if (v == null || v === "") return `<c r="${at}" s="${style(look, "text")}"/>`;
    if (typeof v === "number" && !veiled(d, unit)) return `<c r="${at}" s="${style(look, unit)}"><v>${unit === "time" ? v / 1440 : Number(v.toPrecision(15))}</v></c>`;
    if (typeof v === "string" && (unit === "day" || unit === "moment")) return `<c r="${at}" s="${style(look, unit)}"><v>${serial(v)}</v></c>`;
    return `<c r="${at}" s="${style(look, typeof v === "number" ? unit : "text")}" t="inlineStr"><is><t xml:space="preserve">${esc(typeof v === "number" ? DOTS : v)}</t></is></c>`;
  };
  const used = new Set<string>();
  const nameOf = (title: string): string => {
    const base = title.replace(/[[\]:*?/\\']/g, " ").replace(/\s+/g, " ").trim().slice(0, 28) || "Sheet";
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base} ${n}`;
    used.add(name.toLowerCase());
    return name;
  };
  const sheet = (rows: string[], widths: number[], extra: { freeze?: boolean; filter?: string; drawing?: boolean; wide?: boolean } = {}) => `${XML}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0"${d.dir === "rtl" ? ' rightToLeft="1"' : ""}>${extra.freeze ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' : ""}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="16"/><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${rows.join("")}</sheetData>${extra.filter ? `<autoFilter ref="${extra.filter}"/>` : ""}<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${extra.wide ? "landscape" : "portrait"}" fitToWidth="1" fitToHeight="0"/>${extra.drawing ? '<drawing r:id="rId1"/>' : ""}</worksheet>`;
  const wide = (text: string) => { let n = 0; for (const c of text) n += /[\u1100-\uffdc]/.test(c) && !/[\ufb50-\ufeff]/.test(c) ? 2 : 1; return n; };

  const front: string[] = [], line = (cells: string, tall?: number) => front.push(`<row r="${front.length + 1}"${tall ? ` ht="${tall}" customHeight="1"` : ""}>${cells}</row>`), next = () => front.length + 1;
  line(cell(1, 0, d.title, "text", "title"), 28);
  line(cell(next(), 0, d.period, "text", "bold"));
  for (const s of [...d.scope, legend(d)]) line(cell(next(), 0, s, "text", "soft"));
  line("");
  const compared = d.figures.some(f => f.before != null);
  line([say("Figure"), say("These dates"), ...(compared ? [say("Before")] : [])].map((h, i) => cell(next(), i, h, "text", i ? "headEnd" : "head")).join(""));
  for (const f of d.figures) line(cell(next(), 0, f.name, "text", "plain") + cell(next(), 1, f.v, f.unit, "plain") + (compared ? cell(next(), 2, f.before, f.unit, "plain") : ""));
  line("");
  for (const w of d.words) line(cell(next(), 0, w, "text", "soft"));
  const chartRow = front.length + 1;
  for (let i = 0; i < 19; i++) line("");
  line(cell(next(), 0, say("What this report does not include"), "text", "bold"));
  for (const m of d.missing.length ? d.missing : [say("Nothing we know of is missing for these dates.")]) line(cell(next(), 0, m, "text", "soft"));
  line("");
  line(cell(next(), 0, `${d.foot} · ${d.made}`, "text", "soft"));

  const tables: DocTable[] = [{ title: d.chart.title, cols: [{ name: say("Dates"), unit: "text" }, { name: d.title, unit: d.chart.unit }], rows: d.chart.points.map(p => ({ cells: [p.name, p.v] })) }, ...d.tables];
  const names = [nameOf(d.title), ...tables.map(t => nameOf(t.title))];
  const sheets = [sheet(front, [34, 20, 20, 16, 16, 16], { drawing: true }), ...tables.map(t => {
    const rows = [`<row r="1" ht="20" customHeight="1">${t.cols.map((c, i) => cell(1, i, c.name, "text", isNumber(c.unit) ? "headEnd" : "head")).join("")}</row>`, ...t.rows.map((r, n) => `<row r="${n + 2}"${r.sub ? ' outlineLevel="1"' : ""}>${t.cols.map((c, i) => cell(n + 2, i, r.cells[i], c.unit, r.sub ? "sub" : "plain")).join("")}</row>`)];
    if (t.total) rows.push(`<row r="${rows.length + 1}">${t.cols.map((c, i) => cell(rows.length + 1, i, t.total![i], c.unit, "total")).join("")}</row>`);
    const widths = t.cols.map((c, i) => Math.min(46, Math.max(wide(c.name) + 5, c.unit === "moment" ? 18 : 12, ...t.rows.slice(0, 300).map(r => (typeof r.cells[i] === "string" && c.unit === "text" ? wide(r.cells[i] as string) + (r.sub ? 5 : 3) : 0)))));
    return sheet(rows, widths, { freeze: true, filter: t.rows.length && !t.rows.some(r => r.sub) ? `A1:${letter(t.cols.length - 1)}${t.rows.length + 1}` : undefined, wide: t.cols.length > 7 });
  })];

  const font = (size: number, colour: string, bold = false) => `<font>${bold ? "<b/>" : ""}<sz val="${size}"/><color rgb="FF${colour.slice(1)}"/><name val="Segoe UI"/><family val="2"/></font>`;
  const fill = (c: string) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${c.slice(1)}"/><bgColor indexed="64"/></patternFill></fill>`;
  const style_xml = `${XML}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="${ids.length}">${ids.map((u, i) => `<numFmt numFmtId="${164 + i}" formatCode="${esc(formats[u])}"/>`).join("")}</numFmts><fonts count="5">${font(10, INK.text)}${font(18, INK.navy, true)}${font(9, INK.soft)}${font(10, "#ffffff", true)}${font(10, INK.text, true)}</fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fill(INK.navy)}${fill(INK.pale)}</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FF${INK.line.slice(1)}"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${styles.length}">${styles.join("")}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

  const n = d.chart.points.length, points = `'${esc(names[1])}'!`, at = (c: string) => `${points}$${c}$2:$${c}$${n + 1}`, paint = (c: string) => `<c:spPr><a:solidFill><a:srgbClr val="${c.slice(1)}"/></a:solidFill></c:spPr>`;
  const usual = d.chart.unit === "money" ? INK.up : INK.other, drawn = n > 0 && !(d.hide && d.chart.unit === "money");
  const axisText = `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="800"><a:solidFill><a:srgbClr val="${INK.soft.slice(1)}"/></a:solidFill></a:defRPr></a:pPr><a:endParaRPr lang="en-US"/></a:p></c:txPr>`;
  const chart = `${XML}<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${REL}"><c:roundedCorners val="0"/><c:chart><c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr${d.dir === "rtl" ? ' rtl="1"' : ""}><a:defRPr sz="1100" b="1"/></a:pPr><a:r><a:rPr lang="en-US" sz="1100" b="1"/><a:t>${esc(d.chart.title)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/><c:plotArea><c:layout/><c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/><c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:strRef><c:f>${points}$B$1</c:f></c:strRef></c:tx>${paint(usual)}<c:invertIfNegative val="0"/>${d.chart.points.map((p, i) => ((p.v ?? 0) < 0 && d.chart.unit === "money" ? `<c:dPt><c:idx val="${i}"/><c:invertIfNegative val="0"/><c:bubble3D val="0"/>${paint(INK.down)}</c:dPt>` : "")).join("")}<c:cat><c:strLit><c:ptCount val="${n}"/>${d.chart.points.map((p, i) => `<c:pt idx="${i}"><c:v>${esc(p.short)}</c:v></c:pt>`).join("")}</c:strLit></c:cat><c:val><c:numRef><c:f>${at("B")}</c:f></c:numRef></c:val></c:ser><c:gapWidth val="45"/><c:axId val="111"/><c:axId val="222"/></c:barChart><c:catAx><c:axId val="111"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/>${axisText}<c:crossAx val="222"/><c:crosses val="autoZero"/></c:catAx><c:valAx><c:axId val="222"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorGridlines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="${INK.line.slice(1)}"/></a:solidFill></a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="${d.chart.unit === "pct" ? "0%" : "#,##0"}" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>${axisText}<c:crossAx val="111"/><c:crosses val="autoZero"/></c:valAx></c:plotArea><c:plotVisOnly val="1"/></c:chart></c:chartSpace>`;
  const drawing = `${XML}<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">${drawn ? `<xdr:twoCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${chartRow}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>6</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${chartRow + 17}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="2" name="Chart 1" descr="${esc(d.chart.title)}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="${REL}" r:id="rId1"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>` : ""}</xdr:wsDr>`;
  const S = "application/vnd.openxmlformats-officedocument.spreadsheetml", files: [string, string][] = [
    ["[Content_Types].xml", types([], [["xl/workbook.xml", `${S}.sheet.main+xml`], ["xl/styles.xml", `${S}.styles+xml`], ...sheets.map((_, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, `${S}.worksheet+xml`]), ["xl/drawings/drawing1.xml", "application/vnd.openxmlformats-officedocument.drawing+xml"], ["xl/charts/chart1.xml", "application/vnd.openxmlformats-officedocument.drawingml.chart+xml"]])],
    ["_rels/.rels", rels([["rId1", "officeDocument", "xl/workbook.xml"]])],
    ["xl/workbook.xml", `${XML}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><sheets>${names.map((s, i) => `<sheet name="${esc(s)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", rels([...sheets.map((_, i): [string, string, string] => [`rId${i + 1}`, "worksheet", `worksheets/sheet${i + 1}.xml`]), ["rIdS", "styles", "styles.xml"]])],
    ["xl/styles.xml", style_xml],
    ...sheets.map((x, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, x]),
    ["xl/worksheets/_rels/sheet1.xml.rels", rels([["rId1", "drawing", "../drawings/drawing1.xml"]])],
    ["xl/drawings/drawing1.xml", drawing], ["xl/drawings/_rels/drawing1.xml.rels", rels([["rId1", "chart", "../charts/chart1.xml"]])], ["xl/charts/chart1.xml", chart],
  ];
  return zip(files);
}

/** What the report lacks: under the title when it is short, else as a list of its own at the end. */
export const lacks = (d: Doc): { top: string[]; end: string[] } =>
  !d.missing.length ? { top: [say("Nothing we know of is missing for these dates.")], end: [] }
    : d.missing.length < 3 ? { top: d.missing.map(m => `${say("Not in these numbers:")} ${m}`), end: [] } : { top: [], end: d.missing };

// ---- Word ----

/** `chart`: the chart as a PNG, `size` in pixels. */
export async function toWord(d: Doc, chart: { png: Uint8Array; w: number; h: number } | null): Promise<Uint8Array> {
  const rtl = d.dir === "rtl", wideTable = d.tables.some(t => t.cols.length > 8), page = wideTable ? [16838, 11906] : [11906, 16838], room = page[0] - 1700, { top, end } = lacks(d);
  // Without a word on it, Word takes the direction from the computer it is opened on.
  const way = `<w:bidi w:val="${rtl ? 1 : 0}"/>`;
  const run = (text: string, o: { size?: number; bold?: boolean; colour?: string } = {}) => `<w:r><w:rPr><w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI" w:cs="Segoe UI" w:eastAsia="Segoe UI"/>${o.bold ? "<w:b/><w:bCs/>" : ""}<w:color w:val="${(o.colour ?? INK.text).slice(1)}"/><w:sz w:val="${(o.size ?? 10) * 2}"/><w:szCs w:val="${(o.size ?? 10) * 2}"/>${rtl && /[\u0600-\u06ff]/.test(text) ? "<w:rtl/>" : ""}</w:rPr><w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
  const para = (runs: string, o: { after?: number; end?: boolean; keep?: boolean; level?: number } = {}) => `<w:p><w:pPr>${o.keep ? "<w:keepNext/>" : ""}${way}<w:spacing w:before="0" w:after="${o.after ?? 60}"/><w:jc w:val="${o.end ? "end" : "start"}"/>${o.level != null ? `<w:outlineLvl w:val="${o.level}"/>` : ""}</w:pPr>${runs}</w:p>`;
  const tone = { [-1]: INK.down, 0: INK.text, 1: INK.up } as Record<number, string>;
  const table = (cols: DocCol[], rows: { cells: Cell[]; sub?: boolean; bold?: boolean }[]) => {
    const parts = cols.map((c, i) => (c.unit === "moment" ? 1.9 : c.unit !== "text" ? 1 : i ? 1.3 : 2.6)), all = parts.reduce((a, b) => a + b, 0), widths = parts.map(p => Math.floor((room * p) / all));
    const size = cols.length > 8 ? 7.5 : 9;
    const td = (body: string, i: number, fill?: string) => `<w:tc><w:tcPr><w:tcW w:w="${widths[i]}" w:type="dxa"/>${fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill.slice(1)}"/>` : ""}<w:vAlign w:val="center"/></w:tcPr>${body}</w:tc>`;
    return `<w:tbl><w:tblPr><w:bidiVisual w:val="${rtl ? 1 : 0}"/><w:tblW w:w="${room}" w:type="dxa"/><w:tblBorders><w:bottom w:val="single" w:sz="4" w:color="${INK.line.slice(1)}"/><w:insideH w:val="single" w:sz="4" w:color="${INK.line.slice(1)}"/></w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="70" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${widths.map(w => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid><w:tr><w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>${cols.map((c, i) => td(para(run(c.name, { size, bold: true, colour: "#ffffff" }), { after: 30, end: isNumber(c.unit), keep: true }), i, INK.navy)).join("")}</w:tr>${rows.map((r, n) => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${cols.map((c, i) => { const s = shown(d, c.unit, r.cells[i]); return td(para(run((r.sub && !i ? "\u2003" : "") + s.text, { size, bold: r.bold, colour: s.tone ? tone[s.tone] : r.sub ? INK.soft : INK.text }), { after: 20, end: isNumber(c.unit), keep: n < 2 }), i, r.bold ? INK.pale : undefined); }).join("")}</w:tr>`).join("")}</w:tbl>${para("", { after: 120 })}`;
  };
  const heading = (t: string) => para(run(t, { size: 13, bold: true, colour: INK.navy }), { after: 80, keep: true, level: 1 });
  const compared = d.figures.some(f => f.before != null);
  const cx = Math.round(room * 635), cy = chart ? Math.round((cx * chart.h) / chart.w) : 0;
  const body = [
    para(run(d.title, { size: 22, bold: true, colour: INK.navy }), { after: 40, level: 0 }), para(run(d.period, { size: 11, bold: true }), { after: 40 }),
    ...[...d.scope, legend(d), ...top].map(s => para(run(s, { size: 9, colour: INK.soft }))), para("", { after: 60 }),
    table([{ name: say("Figure"), unit: "text" }, { name: say("These dates"), unit: "count" }, ...(compared ? [{ name: say("Before"), unit: "count" as const }] : [])], []).replace("</w:tr></w:tbl>", `</w:tr>${d.figures.map(f => {
      const w = [Math.floor(room / (compared ? 4 : 3)) * 2, Math.floor(room / (compared ? 4 : 3)), Math.floor(room / 4)], cell = (text: string, colour: string, end: boolean, i: number) => `<w:tc><w:tcPr><w:tcW w:w="${w[i]}" w:type="dxa"/></w:tcPr>${para(run(text, { size: 10, bold: i === 1, colour }), { after: 30, end })}</w:tc>`;
      const a = shown(d, f.unit, f.v), b = shown(d, f.unit, f.before);
      return `<w:tr>${cell(f.name, INK.text, false, 0)}${cell(a.text, a.tone ? tone[a.tone] : INK.text, true, 1)}${compared ? cell(b.text, b.tone ? tone[b.tone] : INK.soft, true, 2) : ""}</w:tr>`;
    }).join("")}</w:tbl>`),
    ...(d.words.length ? [heading(say("In short")), ...d.words.map(w => para(run(w)))] : []),
    ...(chart ? [para("", { after: 60 }), heading(d.chart.title), `<w:p><w:pPr>${way}</w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="1" name="Chart" descr="${esc(d.chart.title)}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="chart.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdC"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`] : []),
    ...d.tables.filter(t => t.rows.length).flatMap(t => [heading(t.title), table(t.cols, [...t.rows, ...(t.total ? [{ cells: t.total, bold: true }] : [])]), ...(t.note ? [para(run(t.note, { size: 9, colour: INK.soft }))] : [])]),
    ...(end.length ? [heading(say("What this report does not include")), ...end.map(m => para(run(m, { size: 9 })))] : []),
    para(run(`${d.foot} · ${d.made}`, { size: 8, colour: INK.soft })),
  ].join("");
  const W = "application/vnd.openxmlformats-officedocument.wordprocessingml";
  return zip([
    ["[Content_Types].xml", types([["png", "image/png"]], [["word/document.xml", `${W}.document.main+xml`]])],
    ["_rels/.rels", rels([["rId1", "officeDocument", "word/document.xml"]])],
    ["word/document.xml", `${XML}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="${REL}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${body}<w:sectPr><w:pgSz w:w="${page[0]}" w:h="${page[1]}"${wideTable ? ' w:orient="landscape"' : ""}/><w:pgMar w:top="850" w:right="850" w:bottom="850" w:left="850" w:header="400" w:footer="400" w:gutter="0"/>${way}</w:sectPr></w:body></w:document>`],
    ["word/_rels/document.xml.rels", rels(chart ? [["rIdC", "image", "media/chart.png"]] : [])],
    ...(chart ? [["word/media/chart.png", chart.png] as [string, Uint8Array]] : []),
  ]);
}

// ---- A web page, also used for printing ----

/** One file that opens anywhere without the site; `fonts` is the address of the site's own letters, for printing. Tables sort when a heading is clicked, and bars answer the mouse. */
export function toPage(d: Doc, fonts?: string): string {
  const cls = (t: number) => (t > 0 ? " up" : t < 0 ? " down" : "");
  const num = (unit: DocUnit, v: Cell | undefined) => { const s = shown(d, unit, v); return `<bdi class="n${cls(s.tone)}"${isNumber(unit) && !/[^\d,.%•–\s]/.test(s.text) ? ' dir="ltr"' : ""}>${esc(s.text)}</bdi>`; };
  const sort = (v: Cell | undefined, unit: DocUnit) => (v == null || veiled(d, unit) ? "" : String(v));
  const table = (t: DocTable) => `<section><h2>${esc(t.title)}</h2><table${t.rows.some(r => r.sub) ? "" : ' class="sorts"'}><thead><tr>${t.cols.map(c => `<th${isNumber(c.unit) ? ' class="e"' : ""}>${esc(c.name)}</th>`).join("")}</tr></thead><tbody>${t.rows.map(r => `<tr${r.sub ? ' class="sub"' : ""}>${t.cols.map((c, i) => `<td${isNumber(c.unit) ? ' class="e"' : ""} data-v="${esc(sort(r.cells[i], c.unit))}">${num(c.unit, r.cells[i])}</td>`).join("")}</tr>`).join("")}</tbody>${t.total ? `<tfoot><tr>${t.cols.map((c, i) => `<td${isNumber(c.unit) ? ' class="e"' : ""}>${num(c.unit, t.total![i])}</td>`).join("")}</tr></tfoot>` : ""}</table>${t.note ? `<p class="soft">${esc(t.note)}</p>` : ""}</section>`;
  const ps = d.chart.points, vs = ps.map(p => p.v ?? 0), top = Math.max(0, ...vs), low = Math.min(0, ...vs), span = top - low || 1, H = 200, w = 1000 / Math.max(1, ps.length), y = (v: number) => ((top - v) / span) * H;
  const every = Math.max(1, Math.ceil(ps.length / 10));
  const chart = !ps.length || (d.hide && d.chart.unit === "money") ? "" : `<section><h2>${esc(d.chart.title)}</h2><svg viewBox="0 0 1000 ${H + 22}" direction="ltr" role="img" aria-label="${esc(d.chart.title)}">${ps.map((p, i) => { const v = p.v ?? 0, a = Math.min(y(v), y(0)), h = Math.max(v ? 1.5 : 0, Math.abs(y(v) - y(0))), s = shown(d, d.chart.unit, p.v); return `<g class="bar"><title>${esc(p.name)}: ${esc(s.text)}</title><rect x="${(i * w).toFixed(2)}" y="0" width="${w.toFixed(2)}" height="${H}" fill="transparent"/><rect x="${(i * w + w * 0.14).toFixed(2)}" y="${a.toFixed(2)}" width="${(w * 0.72).toFixed(2)}" height="${h.toFixed(2)}" rx="2" fill="${d.chart.unit !== "money" ? INK.other : v < 0 ? INK.down : INK.up}"/></g>${i % every ? "" : `<text x="${(i * w + w * 0.14).toFixed(2)}" y="${H + 17}" font-size="12" fill="${INK.soft}">${esc(p.short)}</text>`}`; }).join("")}<line x1="0" x2="1000" y1="${y(0)}" y2="${y(0)}" stroke="${INK.soft}" stroke-width="1"/></svg></section>`;
  const landscape = d.tables.some(t => t.cols.length > 8), { top: under, end } = lacks(d);
  return `<!DOCTYPE html><html lang="${d.lang}" dir="${d.dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(d.title)} · ${esc(d.period)}</title>${fonts ? `<link rel="stylesheet" href="${fonts}">` : ""}<style>
@page{size:A4 ${landscape ? "landscape" : "portrait"};margin:12mm}*{box-sizing:border-box}body{font:14px/1.5 "IBM Plex Sans Arabic","Open Sans","Segoe UI",system-ui,sans-serif;color:${INK.text};background:#fff;max-width:${landscape ? 1180 : 920}px;margin:0 auto;padding:28px;-webkit-print-color-adjust:exact;print-color-adjust:exact}html[lang="en"] body,html[lang="es"] body,html[lang="ru"] body{font-family:"Open Sans","Segoe UI",system-ui,sans-serif}
header{display:flex;justify-content:space-between;align-items:flex-start;gap:24px;border-bottom:3px solid ${INK.navy};padding-bottom:12px}header svg{height:30px;width:auto;color:${INK.navy}}h1{font-size:25px;line-height:1.25;margin:0;color:${INK.navy}}h2{font-size:16px;margin:26px 0 8px;color:${INK.navy};break-after:avoid}p{margin:2px 0}.soft{color:${INK.soft};font-size:12px}
.figs{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:16px 0}.fig{background:${INK.pale};border-radius:8px;padding:9px 12px;break-inside:avoid}.fig span{display:block;font-size:12px;color:${INK.soft}}.fig b{font-size:19px;line-height:1.35}.n{unicode-bidi:isolate;font-variant-numeric:tabular-nums}.up{color:${INK.up}}.down{color:${INK.down}}
ul{margin:4px 0;padding-inline-start:18px}table{width:100%;border-collapse:collapse;font-size:${landscape ? 11 : 12.5}px}th{background:${INK.navy};color:#fff;font-weight:600;text-align:start;padding:6px 8px}td{padding:5px 8px;border-bottom:1px solid ${INK.line}}.e{text-align:end}tr{break-inside:avoid}tbody tr:hover{background:${INK.pale}}.sub td{color:${INK.soft};font-size:.94em}.sub td:first-child{padding-inline-start:24px}tfoot td{font-weight:700;background:${INK.pale}}.sorts th{cursor:pointer}svg .bar:hover{opacity:.7}footer{margin-top:28px;border-top:1px solid ${INK.line};padding-top:8px}
@media(max-width:640px){.figs{grid-template-columns:1fr 1fr}section{overflow-x:auto}}@media print{body{padding:0;max-width:none}section{overflow:visible}}
</style></head><body><header><div><h1>${esc(d.title)}</h1><p><b>${esc(d.period)}</b></p>${[...d.scope, legend(d), ...under].map(s => `<p class="soft">${esc(s)}</p>`).join("")}</div>${d.logo}</header>
<div class="figs">${d.figures.map(f => `<div class="fig"><span>${esc(f.name)}</span><b>${num(f.unit, f.v)}</b>${f.before != null ? `<span>${esc(say("Before"))}: ${num(f.unit, f.before)}</span>` : ""}</div>`).join("")}</div>
${d.words.length ? `<section><h2>${esc(say("In short"))}</h2><ul>${d.words.map(x => `<li>${esc(x)}</li>`).join("")}</ul></section>` : ""}${chart}${d.tables.filter(t => t.rows.length).map(table).join("")}
${end.length ? `<section><h2>${esc(say("What this report does not include"))}</h2><ul class="soft">${end.map(m => `<li>${esc(m)}</li>`).join("")}</ul></section>` : ""}<footer class="soft">${esc(d.foot)} · ${esc(d.made)}</footer>
<script>document.querySelectorAll("table.sorts").forEach(function(t){t.querySelectorAll("th").forEach(function(h,i){h.onclick=function(){var up=h.dataset.up!=="1";h.dataset.up=up?"1":"0";var b=t.tBodies[0];Array.from(b.rows).sort(function(x,y){var a=x.cells[i].dataset.v,c=y.cells[i].dataset.v;if(a===""||c==="")return a===c?0:a===""?1:-1;var n=a-c;return(isNaN(n)?a.localeCompare(c):n)*(up?1:-1)}).forEach(function(r){b.appendChild(r)})}})})</script></body></html>`;
}

// ---- CSV and text to paste ----

/** A text starting with = or + would run as a formula in a spreadsheet. */
export const csvCell = (v: Cell | undefined): string => { if (v == null) return ""; if (typeof v === "number") return String(Number(v.toPrecision(15))); const s = /^\s*[=+\-@\t]/.test(v) ? `'${v}` : v; return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const toCsv = (d: Pick<Doc, "hide">, t: DocTable): string => "\ufeff" + [t.cols.map(c => csvCell(c.unit === "time" ? `${c.name} (${say("{n} min", { n: "" }).trim()})` : c.name)), ...t.rows.map(r => t.cols.map((c, i) => { const v = r.cells[i]; return veiled(d, c.unit) ? DOTS : csvCell(c.unit === "time" && typeof v === "number" ? Math.round(v * 10) / 10 : v); }))].map(r => r.join(",")).join("\r\n");
/** The tables for the clipboard: Excel, Word and e-mail take the HTML, everything else the tabs. */
export function toPaste(d: Doc): { html: string; text: string } {
  const all = d.tables.filter(t => t.rows.length).map(t => ({ t, rows: [...t.rows.map(r => r.cells), ...(t.total ? [t.total] : [])] }));
  const raw = (v: Cell | undefined, u: DocUnit) => (typeof v === "number" && u === "money" ? (d.hide ? DOTS : v.toFixed(d.dec)) : v == null ? "" : shown(d, u, v).text);
  return {
    html: all.map(({ t, rows }) => `<p><b>${esc(t.title)}</b></p><table dir="${d.dir}" border="1" cellspacing="0" cellpadding="4"><tr>${t.cols.map(c => `<th>${esc(c.name)}</th>`).join("")}</tr>${rows.map(r => `<tr>${t.cols.map((c, i) => `<td${isNumber(c.unit) ? ' align="right"' : ""}>${esc(raw(r[i], c.unit))}</td>`).join("")}</tr>`).join("")}</table>`).join(""),
    text: all.map(({ t, rows }) => [t.title, t.cols.map(c => c.name).join("\t"), ...rows.map(r => t.cols.map((c, i) => raw(r[i], c.unit)).join("\t"))].join("\n")).join("\n\n"),
  };
}
/** The report in a few lines, for a message. */
export const toText = (d: Doc): string => [`${d.title} · ${d.period}`, ...d.scope, "", ...d.words, "", ...d.figures.filter(f => !signed(f.unit)).map(f => `${f.name}: ${shown(d, f.unit, f.v).text}`), "", d.foot].join("\n");
