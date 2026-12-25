"""Sends notifications to browsers (Web Push). The message is encrypted for one browser, so the push service in between can't
read it (RFC 8291, aes128gcm of RFC 8188), and signed with the site's own keys (VAPID, RFC 8292)."""
import base64
import json
import os
import time
from dataclasses import dataclass
from typing import Any

import httpx
import jwt
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.hashes import SHA256
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat

from . import settings
from .web import web

CURVE = ec.SECP256R1()
RECORD = 4096
KEPT_SECONDS = 6 * 3600  # how long a push service keeps a message for a phone that is off
# The push services browsers use: Google, Mozilla, Apple and Microsoft. The server posts to nothing else, so a made-up "device" can't make
# it call any other address.
SERVICES = (".fcm.googleapis.com", ".push.services.mozilla.com", ".push.apple.com", ".notify.windows.com")


def raw(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def point(key: ec.EllipticCurvePublicKey) -> bytes:
    return key.public_bytes(Encoding.X962, PublicFormat.UncompressedPoint)


@dataclass(frozen=True)
class Sender:
    """The site itself, as the push services know it."""
    public: str
    private: ec.EllipticCurvePrivateKey
    subject: str


def sender_from(public: str, private: str, subject: str) -> Sender | None:
    """None when the keys are missing or don't belong together: alerts are off then."""
    try:
        key = ec.derive_private_key(int.from_bytes(raw(private)), CURVE)
        fine = raw(public) == point(key.public_key()) and subject.startswith(("mailto:", "https://"))
    except ValueError:
        return None
    return Sender(public, key, subject) if fine else None


SENDER = sender_from(settings.VAPID_PUBLIC_KEY, settings.VAPID_PRIVATE_KEY, settings.VAPID_SUBJECT)


def is_push_address(address: str) -> bool:
    try:
        url = httpx.URL(address)
    except (httpx.InvalidURL, ValueError):
        return False
    return len(address) <= 1000 and url.scheme == "https" and url.port is None and not url.userinfo and f".{url.host}".endswith(SERVICES)


def are_device_keys(public: str, secret: str) -> bool:
    try:
        key = raw(public)
        ec.EllipticCurvePublicKey.from_encoded_point(CURVE, key)  # refuses a point that is not on the curve
        return len(key) == 65 and len(raw(secret)) == 16
    except ValueError:
        return False


def sealed(text: bytes, browser: bytes, secret: bytes, key: ec.EllipticCurvePrivateKey | None = None, salt: bytes | None = None) -> bytes:
    """The message as only this browser can read it. A new key and salt every time; only the test gives its own."""
    key, salt = key or ec.generate_private_key(CURVE), salt or os.urandom(16)
    mine = point(key.public_key())

    def derived(length: int, salt: bytes, info: bytes, source: bytes) -> bytes:
        return HKDF(SHA256(), length, salt, info).derive(source)

    shared = key.exchange(ec.ECDH(), ec.EllipticCurvePublicKey.from_encoded_point(CURVE, browser))
    source = derived(32, secret, b"WebPush: info\0" + browser + mine, shared)
    content_key, nonce = (derived(length, salt, b"Content-Encoding: " + name + b"\0", source) for length, name in ((16, b"aes128gcm"), (12, b"nonce")))
    # One record, ended by a 2.
    return salt + RECORD.to_bytes(4) + bytes([len(mine)]) + mine + AESGCM(content_key).encrypt(nonce, text + b"\2", None)


def authorization(address: str, sender: Sender, now: float | None = None) -> str:
    """Tells the push service who is sending."""
    claims = {"aud": f"https://{httpx.URL(address).host}", "exp": int(now or time.time()) + 12 * 3600, "sub": sender.subject}
    return f"vapid t={jwt.encode(claims, sender.private, algorithm='ES256')}, k={sender.public}"


async def send(device: Any, message: dict[str, str], sender: Sender) -> str:
    """"sent", "failed", or "gone" when the browser no longer wants alerts: forget the device."""
    address = device["endpoint"]
    body = sealed(json.dumps(message, ensure_ascii=False).encode(), raw(device["p256dh"]), raw(device["auth"]))
    try:
        reply = await web().post(address, content=body, timeout=10, headers={
            "ttl": str(KEPT_SECONDS), "urgency": "normal", "content-encoding": "aes128gcm", "content-type": "application/octet-stream", "authorization": authorization(address, sender)})
    except httpx.HTTPError:
        return "failed"
    return "gone" if reply.status_code in (404, 410) else "sent" if reply.is_success else "failed"
