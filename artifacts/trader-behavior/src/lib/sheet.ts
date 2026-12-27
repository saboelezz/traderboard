/** Reads a spreadsheet the customer picks: the first sheet of an Excel file, or a CSV file, as rows of text. The file never leaves the browser. */
export interface Sheet { rows: string[][]; /** Days to add to a date written as a number: files from old Macs count from 1904. */ shift: number }
const MOST = 30_000_000, ROWS = 5000;

const say8 = (b: Uint8Array) => new TextDecoder("utf-8").decode(b);
const plain = (s: string) => s.replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

async function inflate(b: Uint8Array): Promise<Uint8Array> {
  const reader = new Blob([b as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader(), parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MOST) { void reader.cancel(); throw new Error("too big"); }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/** What asks for a file inside a ZIP file by name; null when it is not there. */
function unzip(b: Uint8Array): (name: string) => Promise<string | null> {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), files = new Map<string, { how: number; size: number; at: number }>();
  let end = b.length - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("not a ZIP file");
  for (let i = 0, at = v.getUint32(end + 16, true); i < v.getUint16(end + 10, true); i++) {
    const name = v.getUint16(at + 28, true);
    files.set(say8(b.subarray(at + 46, at + 46 + name)).replace(/^\//, ""), { how: v.getUint16(at + 10, true), size: v.getUint32(at + 20, true), at: v.getUint32(at + 42, true) });
    at += 46 + name + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
  }
  return async name => {
    const f = files.get(name);
    if (!f) return null;
    const start = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true), body = b.subarray(start, start + f.size);
    return say8(f.how === 0 ? body : await inflate(body));
  };
}

const texts = (xml: string) => [...xml.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, "").matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map(m => plain(m[1])).join("");
const column = (ref: string) => [...ref.replace(/[^A-Z]/g, "")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

async function excel(b: Uint8Array): Promise<Sheet> {
  const file = unzip(b), book = (await file("xl/workbook.xml")) ?? "", links = (await file("xl/_rels/workbook.xml.rels")) ?? "";
  const id = book.match(/<(?:\w+:)?sheet\b[^>]*?\br:id="([^"]+)"/)?.[1];
  const link = [...links.matchAll(/<Relationship\b[^>]*>/g)].map(m => m[0]).find(l => l.includes(`Id="${id}"`))?.match(/Target="([^"]+)"/)?.[1] ?? "worksheets/sheet1.xml";
  const xml = await file(link.startsWith("/") ? link.slice(1) : `xl/${link}`);
  if (xml == null) throw new Error("no sheet");
  const shared = [...((await file("xl/sharedStrings.xml")) ?? "").matchAll(/<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>/g)].map(m => texts(m[1]));
  const rows: string[][] = [];
  for (const [, inside] of xml.matchAll(/<(?:\w+:)?row\b[^>]*?(?<!\/)>([\s\S]*?)<\/(?:\w+:)?row>/g)) {
    if (rows.length >= ROWS) break;
    const cells: string[] = [];
    for (const [, look, body = ""] of inside.matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
      const ref = look.match(/\br="([A-Z]+)\d+"/)?.[1], at = ref ? column(ref) : cells.length, kind = look.match(/\bt="(\w+)"/)?.[1];
      if (at > 100) continue;
      const v = plain(body.match(/<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/)?.[1] ?? "");
      while (cells.length < at) cells.push("");
      cells[at] = (kind === "s" ? shared[Number(v)] ?? "" : kind === "inlineStr" ? texts(body) : kind === "e" ? "" : v).trim();
    }
    rows.push(cells);
  }
  return { rows, shift: /\bdate1904="(1|true)"/.test(book) ? 1462 : 0 };
}

/** Text with commas, semicolons or tabs between its cells, whichever the first lines use most. */
export function cellsOf(text: string): string[][] {
  text = text.replace(/^\ufeff/, "");
  const start = text.split(/\r?\n/, 5).join("\n"), by = ["\t", ";", ","].map(c => [c, start.split(c).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [[]];
  let cell = "", quoted = false;
  const next = () => { rows[rows.length - 1].push(cell.trim()); cell = ""; };
  for (let i = 0; i < text.length && rows.length <= ROWS; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += c; i++; } else quoted = false; }
    else if (c === '"' && !cell.trim()) { quoted = true; cell = ""; }
    else if (c === by) next();
    else if (c === "\n") { next(); rows.push([]); }
    else if (c !== "\r") cell += c;
  }
  next();
  return rows.filter(r => r.some(Boolean));
}

/** Null when it is neither. */
export async function readSheet(file: Blob): Promise<Sheet | null> {
  if (file.size > 10_000_000) return null;
  const b = new Uint8Array(await file.arrayBuffer());
  try {
    if (b[0] === 0x50 && b[1] === 0x4b) return await excel(b);
    // The old Excel format, pictures and documents.
    const wide = b[0] === 0xff && b[1] === 0xfe ? "utf-16le" : b[0] === 0xfe && b[1] === 0xff ? "utf-16be" : null;
    if (!wide && b.subarray(0, 2000).includes(0)) return null;
    return { rows: cellsOf(new TextDecoder(wide ?? "utf-8").decode(b)), shift: 0 };
  } catch {
    return null;
  }
}
