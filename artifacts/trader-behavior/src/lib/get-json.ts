/** GET a JSON endpoint. Throws on an error reply, so an expired login never reaches a page as data. */
export async function getJson(url: string) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Request failed (${r.status})`);
  return r.json();
}

/** Sends JSON to an endpoint. Throws on an error reply. */
export async function sendJson(url: string, method: "POST" | "PUT" | "DELETE", body?: unknown) {
  const r = await fetch(url, { method, ...(body !== undefined && { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }) });
  if (!r.ok) throw new Error(`Request failed (${r.status})`);
}
