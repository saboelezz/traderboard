"""Writing to us: anyone can on the Contact page, members also with the Feedback button. Each message comes to our mailbox (CONTACT_EMAIL).

The site never shows that address. What a visitor writes is not kept here, so when it can't be sent they are told at once. What a member
writes is kept by the older server for the Admin page, and the mailbox gets a copy.
"""
import json
import logging
import re
from typing import Any

from fastapi import APIRouter, Depends, Request
from starlette.background import BackgroundTask, BackgroundTasks
from starlette.responses import Response

from . import mail, settings
from .answers import answer, asked_json
from .auth import signed_in, visitor_address
from .invites import people
from .limits import Limit, TooMany

log = logging.getLogger("traderboard")
router = APIRouter()
# What a message can be about: the cards of the Contact page (trader-behavior/src/lib/topics.ts) and the kinds of the Feedback button.
TOPICS = {"joining": "Joining or signing in", "uses": "What TraderBoard can do", "privacy": "Data and privacy", "plans": "Plans and prices",
          "problem": "Something doesn’t work", "idea": "An idea", "together": "Working together", "other": "Something else"}
KINDS = {"idea": "Idea", "problem": "Problem", "question": "Question", "praise": "Something they like"}
LANGUAGES = {"en": "English", "ar": "Arabic", "tr": "Turkish", "es": "Spanish", "pt": "Portuguese", "fr": "French", "zh": "Chinese", "ko": "Korean", "ru": "Russian"}
ATOM = r"[\w!#$%&'*+/=?^`{|}~-]+"
ADDRESS = re.compile(rf"{ATOM}(\.{ATOM})*@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+", re.ASCII)
MOST = 3000
one_visitor, everyone = Limit(5, 3600), Limit(60, 3600)


def can_send() -> bool:
    return bool(settings.CONTACT_EMAIL and (mail.ON or settings.AT_HOME))


def is_address(text: str) -> bool:
    return len(text) <= 254 and ADDRESS.fullmatch(text) is not None


def asked(body: Any) -> dict[str, str]:
    """What the page sent. Whatever is missing, or is no text, is empty."""
    sent = {k: body.get(k) if isinstance(body, dict) else None for k in ("about", "message", "email", "lang", "website")}
    return {k: v.strip() if isinstance(v, str) else "" for k, v in sent.items()}


def wrong(m: dict[str, str]) -> str:
    """Which part has to be put right before this can be sent. Empty when all is well."""
    if m["about"] not in TOPICS or m["website"]:  # people never see the box "website", so only a robot fills it in
        return "page"
    if not 3 <= len(m["message"]) <= MOST:
        return "message"
    return "" if is_address(m["email"]) else "email"


def letter(topic: str, message: str, about: list[str]) -> tuple[str, str]:
    """Its subject says the topic and how the message begins, so the list in the mailbox already tells what each one is."""
    clean = message.encode("utf-8", "replace").decode()
    start = "".join(c for c in " ".join(clean.split()) if c.isprintable())
    return f"{topic}: {start[:60]}{'…' if len(start) > 60 else ''}", "\n".join([clean, "", "─" * 24, *about, ""])


def press_reply(email: str) -> str:
    """Our letters come from our own address, and some mail programs answer those to ourselves. So it says where the answer has to go."""
    return f"To answer, press Reply and check that it goes to {email}."


async def to_us(topic: str, message: str, about: list[str], reply_to: str) -> bool:
    subject, text = letter(topic, message, about)
    if mail.ON:
        return await mail.send_mail(settings.CONTACT_EMAIL, subject, text, reply_to)
    log.info("A letter to our mailbox, not sent from this computer:\n%s\n\n%s", subject, text)
    return True


@router.post("/api/contact")
async def from_anyone(request: Request) -> Response:
    """The Contact page. It says "we got it" only once the mailbox has it."""
    m = asked(await asked_json(request))
    if why := wrong(m):
        return answer(request, {"error": "Please check what you wrote.", "why": why}, 400)
    if wait := one_visitor.wait(visitor_address(request)):
        raise TooMany(wait)
    about = [f"Topic: {TOPICS[m['about']]}", f"From: {m['email']}, on the Contact page", f"Language: {LANGUAGES.get(m['lang'], 'English')}"]
    if m["about"] == "problem":
        about.append(f"Browser: {request.headers.get('user-agent', 'not known')[:300]}")
    about += ["", press_reply(m["email"])]
    if not can_send() or everyone.wait("") or not await to_us(TOPICS[m["about"]], m["message"], about, m["email"]):
        return answer(request, {"error": "Your message was not sent. Please try again."}, 503)
    return answer(request, {"sent": True}, 201)


async def _copy(user: str, sent: dict[str, Any]) -> None:
    who = (await people([user])).get(user, {})
    email, kind = who.get("email") or "", KINDS.get(sent["kind"], sent["kind"])
    how = (f"{press_reply(email)} An answer on the Admin page shows on their Feedback page instead." if is_address(email)
           else "Their email address could not be read just now. An answer on the Admin page shows on their Feedback page.")
    about = [f"Topic: {kind}", f"From: {' '.join(filter(None, (who.get('name'), email))) or user}, a member"]
    if sent.get("page"):
        about.append(f"Page: {str(sent['page']).split('?')[0].split('#')[0]}")
    await to_us(kind, sent["message"], [*about, "", how, f"https://{settings.DOMAIN}/admin"], email if is_address(email) else "")


@router.post("/api/feedback")
async def from_member(request: Request, user: str = Depends(signed_in)) -> Response:
    """The Feedback button. The older server checks the message and keeps it; only then a copy goes out, and nobody waits for that."""
    body = await request.body() if 0 < int(request.headers.get("content-length", 0)) <= 100_000 else b""
    reply = await request.app.state.old.send(request)
    if body and reply.status_code == 201 and can_send():
        reply.background = BackgroundTasks([*([reply.background] if reply.background else []), BackgroundTask(_copy, user, json.loads(body))])
    return reply
