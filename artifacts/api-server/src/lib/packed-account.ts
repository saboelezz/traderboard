import { promisify } from "node:util";
import { gunzip } from "node:zlib";

/** The rows of one account by table name, as api-python/scripts/pack_account.py writes them. */
export type Packed = Record<string, Record<string, unknown>[] | undefined>;

const MOST_BYTES = 150_000_000;

/** The file's tables, or null when it is not a packed account. */
export async function readPacked(file: Buffer): Promise<Packed | null> {
  try {
    const read = JSON.parse((await promisify(gunzip)(file, { maxOutputLength: MOST_BYTES })).toString("utf8")) as { traderboard?: number; tables?: Packed };
    if (read.traderboard !== 1 || !read.tables || typeof read.tables !== "object") return null;
    const rows = Object.values(read.tables);
    return rows.every(list => Array.isArray(list) && list.every(r => r && typeof r === "object" && !Array.isArray(r))) ? read.tables : null;
  } catch {
    return null;
  }
}
