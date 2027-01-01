"""Who is signed in: checks the sign-in token that Clerk gives the browser.

The example accounts are shared sets of invented trades that anyone can look at, signed in or not, and nobody can change:
coins on exchanges, currencies and gold on MetaTrader, and one trader with both. The site asks for one with the "x-example"
header. Sign-in ids start with "user_", so no customer can have their ids.
"""
import base64
import hashlib
import time
from typing import Any

import httpx
import jwt
from fastapi import Request

from . import settings
from .web import web

SKEW_SECONDS = 5
EXAMPLES = {"1": "example", "mt": "example-mt", "both": "example-both"}  # by header, as in api-server/src/lib/example-trades.ts
COIN_EXAMPLES = {EXAMPLES["1"], EXAMPLES["both"]}  # those with accounts on exchanges
EXAMPLE_USERS = set(EXAMPLES.values())
_keys: dict[str, Any] = {}
_keys_until = 0.0
_inside: set[str] = set()  # everyone found to be in, so it is asked once


def cookie_suffix(publishable_key: str) -> str:
    """Clerk marks its cookies with a piece of the site's public key, so two sites on one address don't mix."""
    return base64.urlsafe_b64encode(hashlib.sha1(publishable_key.encode()).digest()).decode()[:8]


def token_of(request: Request) -> str | None:
    header = request.headers.get("authorization", "")
    if header.lower().startswith("bearer "):
        return header[7:].strip() or None
    suffix = cookie_suffix(settings.CLERK_PUBLISHABLE_KEY)
    for name in (f"_{suffix}", ""):
        token = request.cookies.get(f"__session{name}")
        if token:
            # "0" means this browser signed out, even when an older token is still lying around.
            return None if request.cookies.get(f"__client_uat{name}") == "0" else token
    return None


async def _key_for(kid: str | None) -> Any:
    global _keys, _keys_until
    if settings.CLERK_JWT_KEY:
        return settings.CLERK_JWT_KEY.replace("\\n", "\n")
    if time.time() > _keys_until or kid not in _keys:
        # An unknown key asks Clerk again, but never more than once in ten seconds.
        if time.time() > _keys_until - 3590:
            reply = await web().get("https://api.clerk.com/v1/jwks", headers={"authorization": f"Bearer {settings.CLERK_SECRET_KEY}"})
            reply.raise_for_status()
            _keys = {k["kid"]: jwt.PyJWK(k).key for k in reply.json()["keys"] if k.get("kty") == "RSA"}
            _keys_until = time.time() + 3600
    return _keys.get(kid or "")


async def user_of(token: str) -> str | None:
    """The user's ID, or None when the token is not one of ours, not yet valid or no longer valid."""
    try:
        key = await _key_for(jwt.get_unverified_header(token).get("kid"))
        if not key:
            return None
        claims = jwt.decode(token, key, algorithms=["RS256"], leeway=SKEW_SECONDS,
                            options={"require": ["exp", "sub"], "verify_aud": False})
    except (jwt.PyJWTError, KeyError, ValueError):
        return None
    # Only full sign-ins: "pending" means Clerk still wants something from this person.
    if claims.get("sts") == "pending" or not str(claims["sub"]).startswith("user_"):
        return None
    return claims["sub"]


class Refused(Exception):
    def __init__(self, status: int, error: str) -> None:
        self.status, self.error = status, error


async def signed_up(request: Request) -> str:
    """Whoever is signed in, also while they wait for their place (invites.py)."""
    if request.headers.get("x-example") in EXAMPLES:
        raise Refused(403, "Not part of the example account" if request.method == "GET" else "The example account can't be changed")
    token = token_of(request)
    try:
        user = await user_of(token) if token else None
    except httpx.HTTPError as err:  # Clerk can't be reached: not the customer's fault, so they are not signed out
        raise Refused(503, "Something went wrong. Please try again.") from err
    if not user:
        raise Refused(401, "Please sign in")
    return user


async def signed_in(request: Request) -> str:
    """The signed-in customer, for addresses the example account has no part in. Signing up alone opens nothing."""
    user = await signed_up(request)
    if user not in _inside:
        if not await request.app.state.pool.fetchval("select 1 from access where user_id = $1 and let_in_at is not null", user):
            raise Refused(403, "Your place isn't ready yet")
        _inside.add(user)
    return user


async def viewer(request: Request) -> str:
    """Whose data to answer with: the signed-in customer's, or the example's, which can only be read."""
    asked = request.headers.get("x-example")
    if asked in EXAMPLES and request.method == "GET":
        await request.app.state.old.fresh_example(asked)
        return EXAMPLES[asked]
    return await signed_in(request)


def visitor_address(request: Request) -> str:
    """Behind the host's proxy. Good enough for limits, never for deciding who someone is."""
    for name in ("cf-connecting-ip", "x-forwarded-for"):
        first = request.headers.get(name, "").split(",")[0].strip()
        if first:
            return first
    return request.client.host if request.client else "unknown"
