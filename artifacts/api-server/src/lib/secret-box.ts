import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * Locks exchange keys before they are stored, with AES-256-GCM and a key made from the
 * EXCHANGE_KEYS_SECRET setting. Without the setting, keys are never stored and automatic
 * updates are off. Changing the setting makes stored keys unreadable: customers then connect again.
 */
const VERSION = "v1";

function boxKey(secret = process.env["EXCHANGE_KEYS_SECRET"]): Buffer | null {
  if (!secret || secret.length < 16) return null;
  return createHash("sha256").update(secret).digest();
}

export const canStoreKeys = (secret?: string) => boxKey(secret) !== null;

export function lock(text: string, secret?: string): string {
  const key = boxKey(secret);
  if (!key) throw new Error("EXCHANGE_KEYS_SECRET is not set");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return [VERSION, iv.toString("base64"), cipher.getAuthTag().toString("base64"), body.toString("base64")].join(".");
}

/** Null when the text was locked with another secret or was changed. */
export function unlock(locked: string, secret?: string): string | null {
  const key = boxKey(secret);
  const [version, iv, tag, body] = locked.split(".");
  if (!key || version !== VERSION || !iv || !tag || body === undefined) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64"));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(body, "base64")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
