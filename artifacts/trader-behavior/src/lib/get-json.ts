/** GET a JSON endpoint. Throws on an error reply, so an expired login never reaches a page as data. */
export async function getJson(url: string) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Request failed (${r.status})`);
  return r.json();
}
