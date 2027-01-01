"""Messages to us: what is sent, to whom an answer goes, and that nobody hears "we got it" when we didn't."""
import asyncio
import json
import pathlib
import re
from email import message_from_bytes, policy

import httpx
import pytest
from starlette.responses import JSONResponse

from traderboard import auth, contact, mail, settings
from traderboard.limits import Limit
from traderboard.main import app

PAGE = {"about": "joining", "message": "وش صار على مكاني؟\nI joined last week.", "email": "sara.a+tb@example.com", "lang": "ar", "website": ""}


@pytest.fixture
def box(monkeypatch):
    """A mailbox that is set up, and what arrives in it."""
    arrived = []
    monkeypatch.setattr(mail, "ON", True)
    monkeypatch.setattr(mail, "_send", lambda sent: arrived.append(message_from_bytes(sent.as_bytes(), policy=policy.default)))
    monkeypatch.setattr(settings, "SMTP_USER", "box@example.org")
    monkeypatch.setattr(settings, "CONTACT_EMAIL", "us@example.org")
    monkeypatch.setattr(contact, "one_visitor", Limit(5, 3600))
    monkeypatch.setattr(contact, "everyone", Limit(60, 3600))
    return arrived


def post(path, body, headers=None):
    async def run():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as web:
            return await web.post(path, content=json.dumps(body), headers={"content-type": "application/json", **(headers or {})})
    return asyncio.run(run())


def test_the_page_and_the_server_know_the_same_topics():
    page = (pathlib.Path(__file__).parents[2] / "trader-behavior/src/lib/topics.ts").read_text("utf-8")
    assert dict(re.findall(r'id: "(\w+)", name: "([^"]+)"', page)) == contact.TOPICS


def test_what_has_to_be_right_before_it_is_sent():
    def why(**other):
        return contact.wrong(contact.asked({**PAGE, **other}))
    assert why() == "" and why(message="abc") == "" and why(message="x" * 3000) == ""
    assert [why(message=m) for m in ("", "  a  ", None, 7, "x" * 3001)] == ["message"] * 5
    assert [why(about=a) for a in ("", "news", None)] == ["page"] * 3 and why(website="http://spam.example") == "page"
    assert [why(email=e) for e in ("", "sara", "sara@", "sara@example", "a b@example.com", "a@example.com, b@example.com", "a@example.com\nBcc: c@example.com", "سارة@example.com", "x" * 250 + "@a.io")] == ["email"] * 9
    assert contact.wrong(contact.asked(None)) == contact.wrong(contact.asked([1])) == "page"


def test_a_visitors_message_arrives_and_reply_answers_them(box):
    r = post("/api/contact", PAGE)
    assert (r.status_code, r.json()) == (201, {"sent": True})
    [got] = box
    assert (got["To"], got["From"], got["Reply-To"]) == ("us@example.org", "TraderBoard <box@example.org>", PAGE["email"])
    assert got["Subject"] == "Joining or signing in: وش صار على مكاني؟ I joined last week."
    text = got.get_content()
    assert text.startswith(PAGE["message"]) and "Language: Arabic" in text and "Browser" not in text
    assert f"goes to {PAGE['email']}." in text and got["Date"] and got["Message-ID"].endswith("@example.org>")
    # Only where something doesn't work does the browser matter.
    post("/api/contact", {**PAGE, "about": "problem", "message": "Half a letter: \ud83d, and " + "more " * 40}, {"user-agent": "Old Phone 7"})
    assert "Browser: Old Phone 7" in box[1].get_content() and box[1]["Subject"].endswith("…")
    assert "us@example.org" not in r.text


def test_nobody_hears_that_we_got_it_when_we_did_not(box, monkeypatch):
    assert post("/api/contact", {**PAGE, "email": "sara"}).json()["why"] == "email" and not box

    def closed(_):
        raise OSError("no")
    monkeypatch.setattr(mail, "_send", closed)
    assert post("/api/contact", PAGE).status_code == 503
    monkeypatch.setattr(mail, "ON", False)
    assert post("/api/contact", PAGE).status_code == 503  # no mailbox on the real site
    monkeypatch.setattr(settings, "AT_HOME", True)
    assert post("/api/contact", PAGE).status_code == 201  # on someone's own computer it is in the log
    monkeypatch.setattr(settings, "CONTACT_EMAIL", "")
    assert post("/api/contact", PAGE).status_code == 503


def test_nobody_can_fill_the_mailbox(box, monkeypatch):
    def from_(address):
        return post("/api/contact", PAGE, {"x-forwarded-for": address}).status_code
    assert [from_("1.1.1.1") for _ in range(6)] == [201] * 5 + [429] and from_("2.2.2.2") == 201
    monkeypatch.setattr(contact, "everyone", Limit(1, 3600))
    assert [from_("3.3.3.3"), from_("4.4.4.4")] == [201, 503] and len(box) == 7


def test_the_mailbox_gets_a_copy_of_what_a_member_writes(box, monkeypatch):
    async def as_written(token):
        return token

    async def known(ids):
        return {"user_a": {"name": "Sara", "email": "sara@example.com", "emails": set()}}

    class Older:
        status = 201

        async def send(self, request):
            return JSONResponse({"id": 1, **await request.json()}, self.status)
    monkeypatch.setattr(auth, "user_of", as_written)
    monkeypatch.setattr(auth, "_inside", {"user_a", "user_b"})
    monkeypatch.setattr(contact, "people", known)
    monkeypatch.setattr(app.state, "old", Older(), raising=False)
    body = {"kind": "problem", "message": "My fees look too high.", "page": "/income?x=1"}

    r = post("/api/feedback", body, {"authorization": "Bearer user_a"})
    assert (r.status_code, r.json()["message"]) == (201, body["message"])
    assert (box[0]["Subject"], box[0]["Reply-To"]) == ("Problem: My fees look too high.", "sara@example.com")
    assert "From: Sara sara@example.com, a member\nPage: /income\n" in box[0].get_content()
    # The sign-in service does not say who it is: the message still arrives, to be answered on the Admin page.
    post("/api/feedback", body, {"authorization": "Bearer user_b"})
    assert box[1]["Reply-To"] is None and "Admin page" in box[1].get_content()
    # Nothing is copied that was not kept, and nobody writes without an account.
    monkeypatch.setattr(Older, "status", 400)
    assert post("/api/feedback", body, {"authorization": "Bearer user_a"}).status_code == 400
    assert post("/api/feedback", body).status_code == 401 and len(box) == 2
