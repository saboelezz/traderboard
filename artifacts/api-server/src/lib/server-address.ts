/**
 * The internet address this server's requests come from. Binance only allows "Enable Futures" on keys
 * limited to fixed addresses, so the customer has to be told which one to enter. Set SERVER_IPS (comma
 * separated) where the host has fixed ones; otherwise it is looked up, which sends nothing about anyone.
 */
let known: { at: number; ip: string | null } | null = null;
export async function serverAddress(request: typeof fetch = fetch): Promise<string | null> {
  const fixed = process.env.SERVER_IPS?.trim();
  if (fixed) return fixed;
  if (known && Date.now() - known.at < 3_600_000) return known.ip;
  let ip: string | null = null;
  try {
    const text = await (await request("https://1.1.1.1/cdn-cgi/trace", { signal: AbortSignal.timeout(4000) })).text();
    ip = /^ip=([0-9.]+)$/m.exec(text)?.[1] ?? null;
  } catch { /* shown without an address */ }
  known = { at: ip ? Date.now() : Date.now() - 3_540_000, ip }; // after a failure, try again in a minute
  return ip;
}
