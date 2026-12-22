"""Connect Twiggy to a local Postgres, in one step.

    python scripts/setup_postgres.py

Asks for the Postgres password (hidden), creates the `twiggy` database if it is missing, creates the tables,
loads the dataset, and saves DATABASE_URL in .env. Safe to run again: existing data is kept.
"""

import argparse
import getpass
import os
import re
import sys
from pathlib import Path
from urllib.parse import quote

import psycopg
from psycopg import sql

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))


def save_url(env_file: Path, url: str) -> None:
    text = env_file.read_text(encoding="utf-8") if env_file.exists() else ""
    line = f"DATABASE_URL={url}"
    if re.search(r"^DATABASE_URL=.*$", text, re.MULTILINE):
        text = re.sub(r"^DATABASE_URL=.*$", lambda _: line, text, flags=re.MULTILINE)
    else:
        text = (text.rstrip("\n") + "\n" if text else "") + line + "\n"
    env_file.write_text(text, encoding="utf-8")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--host", default="localhost")
    ap.add_argument("--port", type=int, default=5432)
    ap.add_argument("--user", default="postgres")
    ap.add_argument("--db", default="twiggy")
    ap.add_argument("--env-file", type=Path, default=ROOT / ".env")
    a = ap.parse_args()
    # PGPASSWORD is Postgres's own convention, for running this without a prompt.
    password = os.environ.get("PGPASSWORD") or getpass.getpass(
        f"Postgres password for '{a.user}' (nothing shows while you type): ")

    try:
        with psycopg.connect(host=a.host, port=a.port, user=a.user, password=password, dbname="postgres",
                             connect_timeout=10, autocommit=True) as c:
            if c.execute("SELECT 1 FROM pg_database WHERE datname = %s", (a.db,)).fetchone():
                print(f"Database '{a.db}' already exists; keeping it.")
            else:
                c.execute(sql.SQL("CREATE DATABASE {} ENCODING 'UTF8' TEMPLATE template0").format(
                    sql.Identifier(a.db)))
                print(f"Created database '{a.db}'.")
    except psycopg.OperationalError as e:
        print("Could not connect. Nothing was changed.")
        print("The password is wrong." if "password authentication failed" in str(e) else f"Reason: {e}")
        return 1

    url = f"postgresql://{quote(a.user, safe='')}:{quote(password, safe='')}@{a.host}:{a.port}/{a.db}"
    os.environ["DATABASE_URL"] = url

    from sqlalchemy import func, inspect, select

    from app.data.loader import ensure_seeded
    from app.db.models import Dish, Restaurant
    from app.db.session import engine, session_scope

    print("Creating tables and loading the dataset...")
    ensure_seeded()
    with session_scope() as s:
        n_r = s.scalar(select(func.count()).select_from(Restaurant))
        n_d = s.scalar(select(func.count()).select_from(Dish))
    print("Tables:", ", ".join(sorted(inspect(engine()).get_table_names())))
    print(f"Loaded: {n_r} restaurants, {n_d} dishes.")

    save_url(a.env_file, url)
    print(f"Saved DATABASE_URL in {a.env_file.name}. Restart the API to use Postgres.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
