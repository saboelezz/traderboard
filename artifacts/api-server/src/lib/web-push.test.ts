import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { encryptForDevice, isPushEndpoint, newVapidKeys, validDeviceKeys, vapidAuthorization, vapidFromEnv } from "./web-push.ts";

const b = (s: string) => Buffer.from(s, "base64url");

// RFC 8291, Appendix A.
const RFC = {
  plaintext: "When I grow up, I want to be a watermelon",
  asPrivate: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
  uaPublic: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
  salt: "DGv6ra1nlYgDCS1FRnbzlw",
  auth: "BTBZMqHH6r4Tts7J_aSIgg",
  header: "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8",
  ciphertext: "8pfeW0KbunFT06SuDKoJH9Ql87S1QUrdirN6GcG7sFz1y1sqLgVi1VhjVkHsUoEsbI_0LpXMuGvnzQ",
};

test("encryption matches the worked example in RFC 8291", () => {
  const out = encryptForDevice(Buffer.from(RFC.plaintext), b(RFC.uaPublic), b(RFC.auth), { asPrivate: b(RFC.asPrivate), salt: b(RFC.salt) });
  assert.equal(out.header.toString("base64url"), RFC.header);
  assert.equal(out.ciphertext.toString("base64url"), RFC.ciphertext);
});

/** What a browser does with the message: the receiving side of RFC 8291. */
function decryptAsBrowser(body: Buffer, uaPrivate: Buffer, uaPublic: Buffer, auth: Buffer) {
  const salt = body.subarray(0, 16);
  const asPublic = body.subarray(21, 21 + body[20]);
  const ecdh = crypto.createECDH("prime256v1");
  ecdh.setPrivateKey(uaPrivate);
  const h = (k: Buffer, d: Buffer) => crypto.createHmac("sha256", k).update(d).digest();
  const ikm = h(h(auth, ecdh.computeSecret(asPublic)), Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic, Buffer.from([1])]));
  const prk = h(salt, ikm);
  const cek = h(prk, Buffer.from("Content-Encoding: aes128gcm\0\x01", "latin1")).subarray(0, 16);
  const nonce = h(prk, Buffer.from("Content-Encoding: nonce\0\x01", "latin1")).subarray(0, 12);
  const data = body.subarray(21 + body[20]);
  const d = crypto.createDecipheriv("aes-128-gcm", cek, nonce);
  d.setAuthTag(data.subarray(data.length - 16));
  const plain = Buffer.concat([d.update(data.subarray(0, data.length - 16)), d.final()]);
  assert.equal(plain[plain.length - 1], 2);
  return plain.subarray(0, plain.length - 1).toString();
}

test("a browser can read a message encrypted with a fresh key", () => {
  const ua = crypto.createECDH("prime256v1");
  ua.generateKeys();
  const auth = crypto.randomBytes(16);
  const { header, ciphertext } = encryptForDevice(Buffer.from('{"title":"مرحبا"}'), ua.getPublicKey(), auth);
  assert.equal(decryptAsBrowser(Buffer.concat([header, ciphertext]), ua.getPrivateKey(), ua.getPublicKey(), auth), '{"title":"مرحبا"}');
});

test("the VAPID header is a valid ES256 token for the push service's origin", () => {
  const keys = newVapidKeys();
  const header = vapidAuthorization("https://fcm.googleapis.com/fcm/send/abc", { ...keys, subject: "mailto:alerts@example.com" }, Date.UTC(2026, 11, 18));
  const [, token, k] = header.match(/^vapid t=([^,]+), k=(.+)$/)!;
  assert.equal(k, keys.publicKey);
  const [h, p, s] = token.split(".");
  const claims = JSON.parse(b(p).toString());
  assert.equal(claims.aud, "https://fcm.googleapis.com");
  assert.equal(claims.exp, Date.UTC(2026, 11, 18) / 1000 + 12 * 3600);
  const pub = b(keys.publicKey);
  const key = crypto.createPublicKey({ key: { kty: "EC", crv: "P-256", x: pub.subarray(1, 33).toString("base64url"), y: pub.subarray(33).toString("base64url") }, format: "jwk" });
  assert.ok(crypto.verify("sha256", Buffer.from(`${h}.${p}`), { key, dsaEncoding: "ieee-p1363" }, b(s)));
});

test("only real push services are accepted as devices", () => {
  for (const ok of ["https://fcm.googleapis.com/fcm/send/x", "https://web.push.apple.com/abc", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://wns2-par02p.notify.windows.com/w/?token=x"]) {
    assert.ok(isPushEndpoint(ok, {}), ok);
  }
  for (const bad of ["http://fcm.googleapis.com/x", "https://fcm.googleapis.com:8443/x", "https://evil.com/fcm.googleapis.com", "https://fcm.googleapis.com.evil.com/x", "https://127.0.0.1/x", "not a url"]) {
    assert.ok(!isPushEndpoint(bad, {}), bad);
  }
  assert.ok(isPushEndpoint("http://127.0.0.1:9999/p", { ALERTS_TEST_PUSH_ORIGIN: "http://127.0.0.1:9999" }));
  assert.ok(!isPushEndpoint("http://127.0.0.1:9999/p", { ALERTS_TEST_PUSH_ORIGIN: "http://127.0.0.1:9999", NODE_ENV: "production" }));
});

test("device keys and server keys are checked", () => {
  const ua = crypto.createECDH("prime256v1");
  ua.generateKeys();
  assert.ok(validDeviceKeys(ua.getPublicKey().toString("base64url"), crypto.randomBytes(16).toString("base64url")));
  assert.ok(!validDeviceKeys(Buffer.alloc(65, 4).toString("base64url"), crypto.randomBytes(16).toString("base64url")));
  assert.ok(!validDeviceKeys(ua.getPublicKey().toString("base64url"), "short"));
  const keys = newVapidKeys();
  assert.ok(vapidFromEnv({ VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey, VAPID_SUBJECT: "mailto:a@b.co" }));
  assert.equal(vapidFromEnv({ VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey, VAPID_SUBJECT: "me" }), null);
  assert.equal(vapidFromEnv({}), null);
});
