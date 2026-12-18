import crypto from "node:crypto";

/**
 * Sends notifications to browsers (Web Push) with Node's own crypto, no extra package.
 * Message encryption: RFC 8291 (aes128gcm, RFC 8188). Sender identity: VAPID, RFC 8292.
 * Checked against the worked example in RFC 8291, Appendix A (web-push.test.ts).
 */

const b64u = (b: Buffer) => b.toString("base64url");
const unb64u = (s: string) => Buffer.from(s, "base64url");
const hmac = (key: Buffer, data: Buffer) => crypto.createHmac("sha256", key).update(data).digest();
const RECORD_SIZE = 4096;

export interface Device { endpoint: string; p256dh: string; auth: string }
export interface Vapid { publicKey: string; privateKey: string; subject: string }

/** Encrypts a message for one browser. `fixed` is only for tests: a known server key and salt. */
export function encryptForDevice(plaintext: Buffer, uaPublic: Buffer, authSecret: Buffer, fixed?: { asPrivate: Buffer; salt: Buffer }) {
  const ecdh = crypto.createECDH("prime256v1");
  if (fixed) ecdh.setPrivateKey(fixed.asPrivate);
  else ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const salt = fixed?.salt ?? crypto.randomBytes(16);

  const shared = ecdh.computeSecret(uaPublic);
  const prkKey = hmac(authSecret, shared);
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic]);
  const ikm = hmac(prkKey, Buffer.concat([keyInfo, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.from("Content-Encoding: aes128gcm\0\x01", "latin1")).subarray(0, 16);
  const nonce = hmac(prk, Buffer.from("Content-Encoding: nonce\0\x01", "latin1")).subarray(0, 12);

  const cipher = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  // One record, ended by the 0x02 delimiter.
  const ciphertext = Buffer.concat([cipher.update(Buffer.concat([plaintext, Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const header = Buffer.alloc(21);
  salt.copy(header, 0);
  header.writeUInt32BE(RECORD_SIZE, 16);
  header[20] = asPublic.length;
  return { header: Buffer.concat([header, asPublic]), ciphertext };
}

/** The Authorization header that tells the push service who is sending. */
export function vapidAuthorization(endpoint: string, vapid: Vapid, now = Date.now()): string {
  const part = (o: object) => b64u(Buffer.from(JSON.stringify(o)));
  const unsigned = `${part({ typ: "JWT", alg: "ES256" })}.${part({
    aud: new URL(endpoint).origin,
    exp: Math.floor(now / 1000) + 12 * 3600,
    sub: vapid.subject,
  })}`;
  const pub = unb64u(vapid.publicKey);
  const key = crypto.createPrivateKey({
    key: { kty: "EC", crv: "P-256", d: vapid.privateKey, x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) },
    format: "jwk",
  });
  const signature = crypto.sign("sha256", Buffer.from(unsigned), { key, dsaEncoding: "ieee-p1363" });
  return `vapid t=${unsigned}.${b64u(signature)}, k=${vapid.publicKey}`;
}

/** A new pair of VAPID keys, as base64url. */
export function newVapidKeys() {
  const ecdh = crypto.createECDH("prime256v1");
  ecdh.generateKeys();
  return { publicKey: b64u(ecdh.getPublicKey()), privateKey: b64u(ecdh.getPrivateKey()) };
}

/** Keys from the environment, or null when alerts are not set up. */
export function vapidFromEnv(env = process.env): Vapid | null {
  const publicKey = env["VAPID_PUBLIC_KEY"], privateKey = env["VAPID_PRIVATE_KEY"], subject = env["VAPID_SUBJECT"];
  if (!publicKey || !privateKey || !subject) return null;
  if (unb64u(publicKey).length !== 65 || unb64u(privateKey).length !== 32) return null;
  if (!/^(mailto:|https:\/\/)/.test(subject)) return null;
  return { publicKey, privateKey, subject };
}

/**
 * Push services the browsers use. The server only ever posts to these, so a made-up
 * "device" cannot make it call any other address.
 */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /\.notify\.windows\.com$/];

export function isPushEndpoint(raw: string, env = process.env): boolean {
  let url: URL;
  try { url = new URL(raw); } catch { return false; }
  if (raw.length > 1000) return false;
  // Local tests only: a stand-in push service on this machine.
  const test = env["NODE_ENV"] !== "production" ? env["ALERTS_TEST_PUSH_ORIGIN"] : undefined;
  if (test && url.origin === test) return true;
  return url.protocol === "https:" && url.port === "" && PUSH_HOSTS.some(h => h.test(url.hostname));
}

/** A browser's keys must be a P-256 point and a 16-byte secret. */
export function validDeviceKeys(p256dh: string, auth: string): boolean {
  const pub = unb64u(p256dh), secret = unb64u(auth);
  if (pub.length !== 65 || pub[0] !== 4 || secret.length !== 16) return false;
  try {
    // Throws when the point is not on the curve.
    crypto.createPublicKey({ key: { kty: "EC", crv: "P-256", x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) }, format: "jwk" });
    return true;
  } catch { return false; }
}

export type PushResult = "sent" | "gone" | "failed";

/** Sends one message. "gone" means the browser unsubscribed: forget the device. */
export async function sendPush(device: Device, message: object, vapid: Vapid, ttlSeconds = 6 * 3600): Promise<PushResult> {
  const { header, ciphertext } = encryptForDevice(Buffer.from(JSON.stringify(message)), unb64u(device.p256dh), unb64u(device.auth));
  try {
    const r = await fetch(device.endpoint, {
      method: "POST",
      headers: {
        TTL: String(ttlSeconds), Urgency: "normal",
        "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream",
        Authorization: vapidAuthorization(device.endpoint, vapid),
      },
      body: Buffer.concat([header, ciphertext]),
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    if (r.status === 404 || r.status === 410) return "gone";
    return r.ok ? "sent" : "failed";
  } catch {
    return "failed";
  }
}
