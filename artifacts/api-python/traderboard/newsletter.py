"""The newsletter. Someone leaves their address on the page /newsletter, and a note about them comes to our mailbox (CONTACT_EMAIL), where the
list is kept by hand. They are in at once, without a link to open first, and nothing is stored here.
"""
from datetime import datetime, timezone

from fastapi import APIRouter, Request
from starlette.responses import Response

from .answers import answer, asked_json
from .auth import visitor_address
from .contact import LANGUAGES, asked, can_send, is_address, to_us
from .limits import Limit, TooMany

router = APIRouter()
# A robot can't fill our mailbox with notes.
one_visitor, everyone = Limit(5, 3600), Limit(200, 86_400)
_noted: set[tuple[str, str]] = set()  # address and day, so that subscribing twice doesn't make two notes


@router.post("/api/newsletter")
async def subscribe(request: Request) -> Response:
    """They hear "you're in" only once the note about them is in our mailbox."""
    m = asked(await asked_json(request))
    if m["website"] or not is_address(m["email"]):  # people never see the box "website", so only a robot fills it in
        return answer(request, {"error": "Please check what you wrote.", "why": "page" if m["website"] else "email"}, 400)
    if wait := one_visitor.wait(visitor_address(request)):
        raise TooMany(wait)
    now = datetime.now(timezone.utc)
    who = (m["email"].lower(), f"{now:%Y-%m-%d}")
    if who not in _noted:
        if len(_noted) > 10_000:
            _noted.clear()
        _noted.add(who)
        about = [f"Language: {LANGUAGES.get(m['lang'], LANGUAGES['en'])}", f"Subscribed: {now:%Y-%m-%d, %H:%M} UTC", "",
                 "They asked for the newsletter on the website. Keep this address in your list, and take it out when they ask to leave."]
        if not can_send() or everyone.wait("") or not await to_us("New subscriber", m["email"], about, m["email"]):
            _noted.discard(who)
            return answer(request, {"error": "That did not work. Please try again."}, 503)
    return answer(request, {"email": m["email"]}, 201)
