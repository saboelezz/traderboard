"""The newsletter: we hear of everyone who subscribes, once, and nobody is told it worked when it did not."""
import asyncio
import json
from email import message_from_bytes, policy

import httpx
import pytest

from traderboard import mail, newsletter, settings
from traderboard.limits import Limit
from traderboard.main import app

PAGE = {"email": "sara.a+tb@example.com", "lang": "ar", "website": ""}


@pytest.fixture
def box(monkeypatch):
    """A mailbox that is set up, and every letter that leaves it."""
    sent = []
    monkeypatch.setattr(mail, "ON", True)
    monkeypatch.setattr(mail, "_send", lambda letter: sent.append(message_from_bytes(letter.as_bytes(), policy=policy.default)))
    monkeypatch.setattr(settings, "SMTP_USER", "box@example.org")
    monkeypatch.setattr(settings, "CONTACT_EMAIL", "us@example.org")
    for name, most, seconds in (("one_visitor", 5, 3600), ("everyone", 200, 86_400)):
        monkeypatch.setattr(newsletter, name, Limit(most, seconds))
    monkeypatch.setattr(newsletter, "_noted", set())
    return sent


def post(path, body, headers=None):
    async def run():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as web:
            return await web.post(path, content=json.dumps(body), headers={"content-type": "application/json", **(headers or {})})
    return asyncio.run(run())


def test_someone_subscribes_and_we_hear_of_it_once(box):
    for email in (PAGE["email"], PAGE["email"].upper()):  # pressing it twice is no second subscription
        r = post("/api/newsletter", {**PAGE, "email": email})
        assert (r.status_code, r.json()) == (201, {"email": email})
    [note] = box  # to us alone: they get no letter to confirm
    assert (note["To"], note["Subject"], note["Reply-To"]) == ("us@example.org", f"New subscriber: {PAGE['email']}", PAGE["email"])
    assert note.get_content().startswith(PAGE["email"]) and "Language: Arabic\nSubscribed: 20" in note.get_content()
    # Whoever left and comes back the day after is a new subscriber again.
    newsletter._noted = {(email, "2026-01-01") for email, _ in newsletter._noted}
    assert post("/api/newsletter", PAGE).status_code == 201 and len(box) == 2
    assert post("/api/newsletter", {**PAGE, "email": "other@example.com", "lang": "xx"}).status_code == 201 and "Language: English" in box[2].get_content()


def test_nobody_can_fill_our_mailbox(box):
    def from_(address, **other):
        return post("/api/newsletter", {**PAGE, **other}, {"x-forwarded-for": address}).status_code
    assert [post("/api/newsletter", {**PAGE, "email": e}).json()["why"] for e in ("", "sara", None, "a@example.com, b@example.com", "a@example.com\nBcc: c@example.com")] == ["email"] * 5
    assert post("/api/newsletter", {**PAGE, "website": "http://spam.example"}).json()["why"] == "page"
    assert post("/api/newsletter", PAGE, {"content-type": "text/plain"}).status_code == 400 and not box  # a form of another website
    assert [from_("2.2.2.2", email=f"p{n}@example.com") for n in range(6)] == [201] * 5 + [429]
    newsletter.everyone.most = 1
    assert from_("3.3.3.3", email="late@example.com") == 503 and len(box) == 5


def test_nobody_hears_that_it_worked_when_it_did_not(box, monkeypatch):
    working = mail._send

    def closed(_):
        raise OSError("no")
    monkeypatch.setattr(mail, "_send", closed)
    assert post("/api/newsletter", PAGE).status_code == 503
    monkeypatch.setattr(mail, "_send", working)
    assert post("/api/newsletter", PAGE).status_code == 201 and len(box) == 1  # the same address once more
    monkeypatch.setattr(mail, "ON", False)
    assert post("/api/newsletter", {**PAGE, "email": "new@example.com"}).status_code == 503  # no mailbox on the real site
