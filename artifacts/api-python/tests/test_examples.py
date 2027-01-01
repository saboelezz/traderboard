"""The example accounts: anyone can look at them, nobody can change them, and which of them have accounts on exchanges."""
from types import SimpleNamespace

import pytest

from traderboard import auth


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.mark.anyio
async def test_each_example_opens_for_everyone_and_stays_as_it_is():
    filled = []

    async def fresh(which):
        filled.append(which)

    def ask(method, which):
        return SimpleNamespace(method=method, headers={"x-example": which}, cookies={}, client=None,
                               app=SimpleNamespace(state=SimpleNamespace(old=SimpleNamespace(fresh_example=fresh))))

    assert [await auth.viewer(ask("GET", which)) for which in ("1", "mt", "both")] == ["example", "example-mt", "example-both"]
    assert filled == ["1", "mt", "both"]  # brought up to now before it is shown
    for which in auth.EXAMPLES:
        for who, method in ((auth.viewer, "POST"), (auth.viewer, "PUT"), (auth.viewer, "PATCH"), (auth.viewer, "DELETE"), (auth.signed_in, "GET"), (auth.signed_up, "GET"), (auth.signed_up, "POST")):
            with pytest.raises(auth.Refused) as refused:
                await who(ask(method, which))
            assert refused.value.status == 403, (which, method)
    assert filled == ["1", "mt", "both"]  # a refusal fills nothing
    with pytest.raises(auth.Refused) as refused:
        await auth.viewer(ask("GET", "both "))
    assert refused.value.status == 401


def test_the_examples_are_nobodys_and_two_of_them_have_exchanges():
    assert len(auth.EXAMPLE_USERS) == len(auth.EXAMPLES) == 3
    assert not any(user.startswith("user_") for user in auth.EXAMPLE_USERS)  # no customer can have these ids
    assert auth.COIN_EXAMPLES == {"example", "example-both"}
