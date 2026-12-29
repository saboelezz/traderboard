"""Who gets in, and with whose code. Needs a PostgreSQL server where databases can be made (TEST_DATABASE_URL), like test:db."""
import asyncio
import os
import pathlib
from email import message_from_bytes, policy

import asyncpg
import httpx
import pytest

from traderboard import auth, invites, mail, settings
from traderboard.db import _prepare
from traderboard.limits import Limit
from traderboard.main import app

SERVER = os.environ.get("TEST_DATABASE_URL", "")
STEPS = sorted((pathlib.Path(__file__).parents[3] / "lib/db/drizzle").glob("*.sql"))


def test_a_code_can_be_typed_in_any_way():
    assert invites.tidy_code(" abcd-efgh ") == "ABCDEFGH" and invites.tidy_code(None) == invites.tidy_code(7) == ""
    assert len({invites.new_code() for _ in range(200)}) == 200


def test_every_language_has_its_letter():
    from traderboard.preferences import CHOICES
    assert set(invites.READY) == set(CHOICES["language"]) and all(text.count("{site}") == 1 for _, text in invites.READY.values())


def test_the_letter_leaves_whole_and_a_broken_mailbox_is_told(monkeypatch):
    sent = []

    class Box:
        def __init__(self, *_, **__): pass
        def __enter__(self): return self
        def __exit__(self, *_): pass
        def login(self, *_): pass
        def send_message(self, letter): sent.append(letter)

    class Closed(Box):
        def login(self, *_): raise OSError("no")

    subject, text = invites.READY["ar"]
    assert asyncio.run(mail.send_mail("a@example.com", subject, text)) is False and not sent  # no mailbox set
    monkeypatch.setattr(mail, "ON", True)
    monkeypatch.setattr(settings, "SMTP_USER", "hello@example.com")
    monkeypatch.setattr(mail.smtplib, "SMTP_SSL", Box)
    assert asyncio.run(mail.send_mail("a@example.com", subject, text)) is True
    read = message_from_bytes(sent[0].as_bytes(), policy=policy.default)
    assert (read["To"], read["Subject"], read.get_content().strip()) == ("a@example.com", subject, text)
    monkeypatch.setattr(mail.smtplib, "SMTP_SSL", Closed)
    assert asyncio.run(mail.send_mail("a@example.com", subject, text)) is False


async def story(ask, db):
    me = lambda who: ask(who, "GET", "/api/invites/me")
    use = lambda who, code: ask(who, "POST", "/api/invites/use", {"code": code})

    # Here before invitations: still in. Someone new waits, and nothing opens for them.
    assert (await me("user_old"))[1]["in"] is True and (await ask("user_old", "GET", "/api/settings"))[0] == 200
    assert await me("user_a") == (200, {"in": False}) and (await ask("user_a", "GET", "/api/settings"))[0] == 403
    assert (await ask("user_a", "GET", "/api/invites/list"))[0] == (await ask("user_a", "POST", "/api/invites/let-in", {"id": "user_a"}))[0] == 403
    assert (await use("user_a", "WRONG"))[0] == (await use("user_a", ""))[0] == (await use("user_a", None))[0] == 404

    # The owner is always in, sees who waits, and lets them in once.
    own = (await me("user_owner"))[1]
    assert own["in"] and own["left"] is None
    seen = (await ask("user_owner", "GET", "/api/invites/list"))[1]
    assert [p["id"] for p in seen["people"]] == ["user_a"] and (seen["inside"], seen["waiting"]) == (2, 1)
    let = lambda who: ask("user_owner", "POST", "/api/invites/let-in", {"id": who})
    assert (await let("user_a"))[1]["told"] is False and (await let("user_a"))[0] == (await let("nobody"))[0] == 404
    assert (await ask("user_a", "GET", "/api/settings"))[0] == 200

    # A member's code lets three people in, never a fourth, also when two come at the same moment.
    code = (await me("user_a"))[1]["code"]
    assert (await me("user_a"))[1] == {"in": True, "code": code, "left": 3}
    assert (await use("user_b", code.lower()[:4] + "-" + code[4:]))[1] == (await use("user_b", code))[1] == {"in": True}
    assert (await use("user_c", code))[0] == 200 and (await me("user_a"))[1]["left"] == 1
    assert sorted(r[0] for r in await asyncio.gather(use("user_d", code), use("user_e", code))) == [200, 409]
    assert (await me("user_a"))[1]["left"] == 0
    assert await db.fetchval("select count(*) from access where invited_by = 'user_a'") == 3
    for n in range(5):  # the owner's own code never runs out
        assert (await use(f"user_f{n}", own["code"]))[0] == 200

    # Every place taken: codes stop, the owner can still open the door.
    settings.BETA_PLACES = await db.fetchval("select count(let_in_at) from access")
    assert (await use("user_g", own["code"]))[1]["why"] == "full" and (await me("user_g"))[1] == {"in": False}
    assert (await let("user_g"))[0] == 200 and (await me("user_g"))[1]["in"]

    # Nobody can try codes for ever.
    assert [(await use("user_h", "WRONG"))[0] for _ in range(11)][-2:] == [404, 429]


@pytest.mark.skipif(not SERVER, reason="TEST_DATABASE_URL is not set")
def test_the_waiting_list(monkeypatch):
    async def as_written(token):
        return token
    monkeypatch.setattr(auth, "user_of", as_written)
    monkeypatch.setattr(auth, "_inside", set())
    monkeypatch.setattr(invites, "guessing", Limit(10, 600))
    monkeypatch.setattr(settings, "ADMIN_USER_IDS", {"user_owner"})
    monkeypatch.setattr(settings, "BETA_PLACES", 100)

    async def nobody(ids):
        return {}
    monkeypatch.setattr(invites, "people", nobody)  # never asks the sign-in service

    async def run():
        name = f"tb_invites_{os.getpid()}"
        admin = await asyncpg.connect(SERVER)
        await admin.execute(f"create database {name}")
        try:
            pool = await asyncpg.create_pool(SERVER.rsplit("/", 1)[0] + "/" + name, min_size=1, max_size=4, init=_prepare)
            for step in STEPS:
                if step.name.startswith("0018"):
                    await pool.execute("insert into settings (user_id) values ('user_old'), (null)")
                await pool.execute(step.read_text("utf-8").replace("--> statement-breakpoint", ""))
            app.state.pool = pool
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as web:
                async def ask(who, method, path, body=None):
                    r = await web.request(method, path, json=body, headers={"authorization": f"Bearer {who}"})
                    return r.status_code, r.json()
                await story(ask, pool)
            await pool.close()
        finally:
            await admin.execute(f"drop database {name} with (force)")
            await admin.close()
    asyncio.run(run())
