"""Test setup: a throwaway SQLite database seeded with the team dataset (data/twiggy_v1).

Set TEST_DATABASE_URL to run the same tests on Postgres. Use an empty test database, never the app's own."""

import os
import tempfile
from pathlib import Path

import pytest

_DB = Path(tempfile.mkdtemp()) / "test.db"
os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL") or f"sqlite:///{_DB.as_posix()}"
os.environ["SARVAM_API_KEY"] = ""  # tests never call the real speech service, whatever is in .env
os.environ.setdefault("JWT_SECRET", "test-secret-at-least-32-bytes-long-xxxxxxxx")

from app.config import get_settings  # noqa: E402

get_settings.cache_clear()

from app.db import session as db_session  # noqa: E402

db_session.configure(get_settings().sqlalchemy_url)

from fastapi.testclient import TestClient  # noqa: E402

from app.data.loader import load  # noqa: E402
from app.main import app  # noqa: E402

load()


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as c:  # runs the lifespan (MCP session manager)
        yield c


@pytest.fixture
def make_token(client):
    def _make(diet="veg", allergens=("peanut",), city="Pune", budget=500) -> str:
        r = client.post("/api/eval/token", json={"diet": diet, "allergens": list(allergens), "city": city,
                                                 "budget": budget})
        assert r.status_code == 200, r.text
        return r.json()["token"]
    return _make
