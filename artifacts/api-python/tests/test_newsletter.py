"""The newsletter: nobody is in the list who did not open the link in our email, and we hear of everyone who did, once."""
import asyncio
import json
import pathlib
import re
import time
import types
from email import message_from_bytes, policy

import httpx
import pytest

from traderboard import contact, mail, newsletter, settings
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
    for name, most, seconds in (("one_visitor", 5, 3600), ("one_address", 3, 86_400), ("everyone", 200, 86_400), ("opening", 20, 3600)):
        monkeypatch.setattr(newsletter, name, Limit(most, seconds))
    monkeypatch.setattr(newsletter, "_opened", set())
    return sent


def post(path, body, headers=None):
    async def run():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as web:
            return await web.post(path, content=json.dumps(body), headers={"content-type": "application/json", **(headers or {})})
    return asyncio.run(run())


def link_in(letter):
    """What the page reads out of the address when someone opens the link."""
    return re.search(r"#yes=(\S+)", letter.get_content())[1]


def test_someone_confirms_and_we_hear_of_it_once(box, monkeypatch):
    r = post("/api/newsletter", PAGE)
    assert (r.status_code, r.json()) == (201, {"sent": True})
    [asks] = box
    assert (asks["To"], asks["From"], asks["Reply-To"]) == (PAGE["email"], "TraderBoard <box@example.org>", None)
    assert asks["Subject"] == newsletter.CONFIRM["ar"][0] and f"\n\nhttps://{settings.DOMAIN}/ar/newsletter#yes=" in asks.get_content()
    # The address itself is not to be read in the link, and our own mailbox is named nowhere.
    assert "sara" not in link_in(asks) and "us@example.org" not in asks.as_string() and re.fullmatch(r"[\w.-]+[0-9a-f]", link_in(asks))

    for _ in range(2):  # pressing it twice is no second subscription
        r = post("/api/newsletter/yes", {"link": link_in(asks)})
        assert (r.status_code, r.json()) == (201, {"email": PAGE["email"]})
    [_, note] = box
    assert (note["To"], note["Subject"], note["Reply-To"]) == ("us@example.org", f"New subscriber: {PAGE['email']}", PAGE["email"])
    assert note.get_content().startswith(PAGE["email"]) and "Language: Arabic\nConfirmed: 20" in note.get_content()
    # Whoever left and comes back the day after is a new subscriber again.
    monkeypatch.setattr(newsletter, "time", types.SimpleNamespace(time=lambda: time.time() + 86_400))
    post("/api/newsletter", PAGE)
    assert post("/api/newsletter/yes", {"link": link_in(box[2])}).status_code == 201 and len(box) == 4


def test_only_links_that_we_made_count(box):
    now = time.time()
    link = newsletter.link_for(PAGE["email"], "ar", now).split("#yes=")[1]
    assert newsletter.asked_in(link, now) == (PAGE["email"], "ar")
    said, sign = link.split(".")
    other = newsletter.link_for("someone.else@example.com", "ar", now).split("#yes=")[1].split(".")[0]
    for bad in (None, 7, "", ".", said, f"{said}.", f"{said}.{sign[:-1]}", f"{other}.{sign}", f"{said}x.{sign}", link + "x", link.upper(), "ä" + link, "\ud83d"):
        assert newsletter.asked_in(bad, now) is None, bad
    assert newsletter.asked_in(link, now + 6.9 * 86_400) and newsletter.asked_in(link, now + 7.1 * 86_400) is None
    for body in ({"link": f"{other}.{sign}"}, {}, None, [link]):
        assert post("/api/newsletter/yes", body).json()["why"] == "link"
    assert not box


def test_nobody_can_use_it_to_bother_others(box):
    def from_(address, **other):
        return post("/api/newsletter", {**PAGE, **other}, {"x-forwarded-for": address}).status_code
    assert [post("/api/newsletter", {**PAGE, "email": e}).json()["why"] for e in ("", "sara", None, "a@example.com, b@example.com", "a@example.com\nBcc: c@example.com")] == ["email"] * 5
    assert post("/api/newsletter", {**PAGE, "website": "http://spam.example"}).json()["why"] == "page"
    assert post("/api/newsletter", PAGE, {"content-type": "text/plain"}).status_code == 400 and not box  # a form of another website
    assert [from_(f"1.1.1.{n}", email=e) for n, e in enumerate((PAGE["email"], PAGE["email"].upper(), PAGE["email"], PAGE["email"]))] == [201, 201, 201, 429]
    assert [from_("2.2.2.2", email=f"p{n}@example.com") for n in range(6)] == [201] * 5 + [429]
    newsletter.everyone.most = 1
    assert from_("3.3.3.3", email="late@example.com") == 503 and len(box) == 8


def test_nobody_hears_that_it_worked_when_it_did_not(box, monkeypatch):
    post("/api/newsletter", PAGE)
    link, working = link_in(box[0]), mail._send

    def closed(_):
        raise OSError("no")
    monkeypatch.setattr(mail, "_send", closed)
    assert post("/api/newsletter", PAGE).status_code == post("/api/newsletter/yes", {"link": link}).status_code == 503
    monkeypatch.setattr(mail, "_send", working)
    assert post("/api/newsletter/yes", {"link": link}).status_code == 201 and len(box) == 2  # the same link once more
    monkeypatch.setattr(mail, "ON", False)
    assert post("/api/newsletter", {**PAGE, "email": "new@example.com"}).status_code == 503  # no mailbox on the real site
    monkeypatch.setattr(settings, "AT_HOME", True)
    assert post("/api/newsletter", {**PAGE, "email": "home@example.com"}).status_code == 201  # on someone's own computer it is in the log
    assert newsletter.link_for("a@example.com", "en", 1).startswith(f"http://{settings.DOMAIN}/newsletter#yes=")


def test_every_language_has_its_letter_and_its_address():
    assert set(newsletter.CONFIRM) == set(contact.LANGUAGES)
    for subject, text in newsletter.CONFIRM.values():
        assert "TraderBoard" in subject and text.count("\n\n{link}\n\n") == 1 and text.endswith("\n\nTraderBoard")
    shown = re.search(r"export const LANGS: Lang\[\] = \[([^\]]+)\]", (pathlib.Path(__file__).parents[2] / "trader-behavior/src/lib/languages.ts").read_text("utf-8"))[1]
    assert set(re.findall(r"\w+", shown)) - {"en"} == newsletter.ADDRESSES
