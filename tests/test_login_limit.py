"""Guessing a password is limited per email, whether or not the email has an account."""

from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

from sqlalchemy import func, select, update

from app.db.models import LoginAttempt
from app.db.session import session_scope
from app.services.auth import LOGIN_WINDOW, MAX_WRONG_PASSWORDS

GOOD = "correct-horse"


def new_email(client) -> str:
    email = f"{uuid4().hex}@example.com"
    r = client.post("/api/auth/signup", json={"email": email, "password": GOOD, "name": "Asha"})
    assert r.status_code == 200, r.text
    return email


def login(client, email, password="wrong-password"):
    return client.post("/api/auth/login", json={"email": email, "password": password})


def test_after_too_many_wrong_passwords_even_the_right_one_waits(client):
    email, other = new_email(client), new_email(client)
    assert [login(client, email).status_code for _ in range(MAX_WRONG_PASSWORDS)] == [401] * MAX_WRONG_PASSWORDS
    r = login(client, f"  {email.upper()} ", GOOD)  # the same email, typed differently
    assert r.status_code == 429 and r.json()["error"] == "TOO_MANY_ATTEMPTS" and "15 minutes" in r.json()["message"]
    assert login(client, other, GOOD).status_code == 200  # nobody else is affected

    with session_scope() as db:  # 15 minutes later
        db.execute(update(LoginAttempt).values(created_at=LoginAttempt.created_at - LOGIN_WINDOW)
                   if db.bind.dialect.name != "sqlite" else
                   update(LoginAttempt).values(created_at=func.datetime(LoginAttempt.created_at, "-16 minutes")))
    assert login(client, email, GOOD).status_code == 200


def test_signing_in_clears_the_count(client):
    email = new_email(client)
    for _ in range(2):
        assert {login(client, email).status_code for _ in range(MAX_WRONG_PASSWORDS - 1)} == {401}
        assert login(client, email, GOOD).status_code == 200


def test_an_unknown_email_is_limited_the_same_way(client):
    email = f"{uuid4().hex}@example.com"
    assert [login(client, email).status_code for _ in range(MAX_WRONG_PASSWORDS + 2)] == [401] * MAX_WRONG_PASSWORDS + [429] * 2


def test_guesses_sent_at_once_are_limited_and_the_email_is_not_stored(client):
    email = new_email(client)
    with ThreadPoolExecutor(8) as pool:
        codes = list(pool.map(lambda _: login(client, email).status_code, range(MAX_WRONG_PASSWORDS + 10)))
    assert codes.count(401) <= MAX_WRONG_PASSWORDS and set(codes) <= {401, 429}
    with session_scope() as db:
        assert all("@" not in k and len(k) == 64 for k in db.scalars(select(LoginAttempt.key)))
