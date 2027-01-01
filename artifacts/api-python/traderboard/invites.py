"""TraderBoard opens by invitation. Whoever signs up waits in line and gets in with the code of someone who is in, or when the owner lets them in.

One row per person in the table "access"; both servers answer only people whose row says they are in (auth.py, requireUser.ts).
"""
import logging
import secrets
import time
from typing import Any

import httpx
from fastapi import APIRouter, Depends, Request
from starlette.responses import Response

from . import settings
from .answers import answer, asked_json
from .auth import Refused, signed_up
from .limits import Limit, TooMany
from .mail import send_mail
from .preferences import CHOICES
from .web import web

log = logging.getLogger("traderboard")
router = APIRouter()
LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"  # none that look alike
asking, guessing = Limit(60, 60), Limit(10, 600)

READY = {
    "en": ("Your place at TraderBoard is ready", "Hello,\n\nThank you for waiting. Your place at TraderBoard is ready.\n\nOpen {site} and sign in with this e-mail address.\n\nWe are happy to have you with us,\nTraderBoard"),
    "ar": ("مكانك في TraderBoard جاهز", "حيّاك الله،\n\nشكرًا على انتظارك. مكانك في TraderBoard صار جاهزًا.\n\nافتح {site} وسجّل الدخول بهذا البريد.\n\nيسعدنا وجودك معنا،\nTraderBoard"),
    "tr": ("TraderBoard'daki yerin hazır", "Merhaba,\n\nBeklediğin için teşekkür ederiz. TraderBoard'daki yerin hazır.\n\n{site} adresini aç ve bu e-posta adresiyle giriş yap.\n\nAramızda olduğun için mutluyuz,\nTraderBoard"),
    "es": ("Tu lugar en TraderBoard está listo", "Hola:\n\nGracias por esperar. Tu lugar en TraderBoard está listo.\n\nAbre {site} e inicia sesión con esta dirección de correo.\n\nNos alegra tenerte con nosotros,\nTraderBoard"),
    "zh": ("你在 TraderBoard 的名额已准备好", "你好：\n\n感谢你的耐心等待。你在 TraderBoard 的名额已准备好。\n\n请打开 {site}，用这个邮箱登录。\n\n很高兴有你加入，\nTraderBoard"),
    "ru": ("Ваше место в TraderBoard готово", "Здравствуйте!\n\nСпасибо за ожидание. Ваше место в TraderBoard готово.\n\nОткройте {site} и войдите с этим адресом почты.\n\nРады видеть вас с нами,\nTraderBoard"),
    "ko": ("TraderBoard 자리가 준비되었습니다", "안녕하세요.\n\n기다려 주셔서 감사합니다. TraderBoard 자리가 준비되었습니다.\n\n{site} 에 접속해 이 이메일 주소로 로그인해 주세요.\n\n함께하게 되어 기쁩니다.\nTraderBoard"),
    "fr": ("Ta place chez TraderBoard est prête", "Bonjour,\n\nMerci d'avoir attendu. Ta place chez TraderBoard est prête.\n\nOuvre {site} et connecte-toi avec cette adresse e-mail.\n\nNous sommes heureux de t'avoir avec nous,\nTraderBoard"),
    "pt": ("Seu lugar no TraderBoard está pronto", "Olá,\n\nObrigado por esperar. Seu lugar no TraderBoard está pronto.\n\nAbra {site} e entre com este endereço de e-mail.\n\nFicamos felizes em ter você conosco,\nTraderBoard"),
}


def new_code() -> str:
    return "".join(secrets.choice(LETTERS) for _ in range(8))


def tidy_code(typed: Any) -> str:
    """As it is stored, however it was typed: small letters, spaces, a dash in the middle."""
    return "".join(c for c in typed.upper() if c.isalnum())[:20] if isinstance(typed, str) else ""


async def people(ids: list[str]) -> dict[str, dict[str, Any]]:
    """Names and proven e-mail addresses, from the sign-in service. Empty when it can't be asked."""
    if not ids:
        return {}
    try:
        reply = await web().get("https://api.clerk.com/v1/users", params=[("limit", "100"), *(("user_id", i) for i in ids[:100])],
                                headers={"authorization": f"Bearer {settings.CLERK_SECRET_KEY}"})
        reply.raise_for_status()
        known = {}
        for u in reply.json():
            proven = [e for e in u.get("email_addresses", []) if (e.get("verification") or {}).get("status") == "verified"]
            first = next((e for e in proven if e["id"] == u.get("primary_email_address_id")), proven[0] if proven else None)
            known[u["id"]] = {"name": " ".join(n for n in (u.get("first_name"), u.get("last_name")) if n) or None,
                              "email": first and first["email_address"], "emails": {e["email_address"].lower() for e in proven}}
        return known
    except (httpx.HTTPError, ValueError, KeyError) as err:
        log.warning("The sign-in service did not tell who is waiting: %s", type(err).__name__)
        return {}


_owners: dict[str, tuple[bool, float]] = {}


async def runs_the_site(user: str) -> bool:
    if user in settings.ADMIN_USER_IDS:
        return True
    if not settings.ADMIN_EMAILS:
        return False
    known, until = _owners.get(user, (False, 0.0))
    if until < time.monotonic():
        found = await people([user])
        if not found:
            return False  # asked again next time
        known = bool(found.get(user, {}).get("emails", set()) & settings.ADMIN_EMAILS)
        if len(_owners) > 10_000:
            _owners.clear()
        _owners[user] = known, time.monotonic() + 600
    return known


async def owner(request: Request, user: str = Depends(signed_up)) -> str:
    if not await runs_the_site(user):
        raise Refused(403, "Admins only")
    return user


async def _line_up(db: Any, user: str, language: Any) -> Any:
    """This person's row, made on their first visit after signing up."""
    language = language if language in CHOICES["language"] else None
    return await db.fetchrow("""insert into access (user_id, language) values ($1, coalesce($2, 'en'))
        on conflict (user_id) do update set language = coalesce($2, access.language) returning *""", user, language)


@router.get("/api/invites/me")
async def my_place(request: Request, user: str = Depends(signed_up)) -> Response:
    """Whether they are in. If so, the code they can give to others."""
    if wait := asking.wait(user):
        raise TooMany(wait)
    db = request.app.state.pool
    row = await _line_up(db, user, request.query_params.get("lang"))
    runs = await runs_the_site(user)
    if runs and not row["let_in_at"]:
        row = await db.fetchrow("update access set let_in_at = now() where user_id = $1 returning *", user)
    if not row["let_in_at"]:
        return answer(request, {"in": False})
    code = row["code"] or await db.fetchval("update access set code = coalesce(code, $2) where user_id = $1 returning code", user, new_code())
    return answer(request, {"in": True, "code": code, "left": None if runs else row["invites_left"]})


@router.post("/api/invites/use")
async def use_code(request: Request, user: str = Depends(signed_up)) -> Response:
    """A code from someone who is in opens the door at once."""
    if wait := guessing.wait(user):
        raise TooMany(wait)
    body = await asked_json(request)
    code = tidy_code(body.get("code") if isinstance(body, dict) else None)
    async with request.app.state.pool.acquire() as db, db.transaction():
        # One at a time, so the last invitation or the last place is never given twice.
        await db.execute("select pg_advisory_xact_lock(hashtext('access'))")
        me = await _line_up(db, user, None)
        if me["let_in_at"]:
            return answer(request, {"in": True})
        by = await db.fetchrow("select user_id, invites_left from access where code = $1 and let_in_at is not null", code) if code else None
        if not by:
            return answer(request, {"error": "No such code", "why": "unknown"}, 404)
        if await db.fetchval("select count(*) from access where let_in_at is not null") >= settings.BETA_PLACES:
            return answer(request, {"error": "Every place is taken", "why": "full"}, 409)
        if by["invites_left"] < 1 and not await runs_the_site(by["user_id"]):
            return answer(request, {"error": "This code was used up", "why": "used"}, 409)
        await db.execute("update access set invites_left = greatest(invites_left - 1, 0) where user_id = $1", by["user_id"])
        await db.execute("update access set let_in_at = now(), invited_by = $2 where user_id = $1", user, by["user_id"])
    return answer(request, {"in": True})


@router.get("/api/invites/list")
async def waiting_list(request: Request, _: str = Depends(owner)) -> Response:
    """For the owner: who waits, first come first, and how many places are taken."""
    db = request.app.state.pool
    count = await db.fetchrow("select count(*) filter (where let_in_at is null) as waiting, count(let_in_at) as inside from access")
    rows = await db.fetch("select user_id, asked_at from access where let_in_at is null order by asked_at limit 100")
    who = await people([r["user_id"] for r in rows])
    return answer(request, {"places": settings.BETA_PLACES, "inside": count["inside"], "waiting": count["waiting"], "people": [
        {"id": r["user_id"], "since": r["asked_at"].isoformat(), "name": who.get(r["user_id"], {}).get("name"), "email": who.get(r["user_id"], {}).get("email")} for r in rows]})


@router.post("/api/invites/let-in")
async def let_in(request: Request, _: str = Depends(owner)) -> Response:
    """The owner opens the door, also beyond the number of places. Tells the person by e-mail when the site has a mailbox."""
    body = await asked_json(request)
    asked = body.get("id") if isinstance(body, dict) else None
    row = await request.app.state.pool.fetchrow("update access set let_in_at = now() where user_id = $1 and let_in_at is null returning language", asked) if isinstance(asked, str) else None
    if not row:
        return answer(request, {"error": "Not found"}, 404)
    email = (await people([asked])).get(asked, {}).get("email")
    subject, text = READY[row["language"]]
    text = text.replace("{site}", f"https://{settings.DOMAIN}")
    return answer(request, {"told": bool(email) and await send_mail(email, subject, text), "email": email, "subject": subject, "text": text})
