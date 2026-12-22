"""Dataset loader for the team's Twiggy Genie dataset (v1), in data/twiggy_v1.

restaurants: id (R001..), name, city, cuisine, description, lat, lng, rating, open_hours, is_open, price_band
dishes:      id (D0001..), restaurant_id, name, veg_type (veg|egg|nonveg), jain_friendly, spice_level,
             allergens (list, or ';'-separated in the CSV), price, prep_minutes, rating

IDs are kept exactly as given: the organisers' automated tests use them.
Reads the JSON files if present, otherwise the CSVs.

Run:  python -m app.data.loader [DATA_DIR]
"""

import csv
import json
import statistics
import sys
from pathlib import Path

from sqlalchemy import insert, select, text, update
from sqlalchemy.orm import Session

from app.config import REPO_ROOT
from app.db.models import VEG_TYPES, Base, Dish, Restaurant
from app.db.session import create_all, session_scope
from app.services.allergens import canonical_list
from app.services.geo import normalise_city

DEFAULT_DATA_DIR = REPO_ROOT / "data" / "twiggy_v1"
SEED_LOCK = 7_201_120  # any fixed number; identifies the "loading the dataset" lock in Postgres


def _bool(v) -> bool:
    if isinstance(v, bool):
        return v
    return str(v).strip().lower() in ("true", "1", "yes", "y", "t")


def _read(data_dir: Path, stem: str) -> list[dict]:
    j, c = data_dir / f"{stem}.json", data_dir / f"{stem}.csv"
    if j.exists():
        data = json.loads(j.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else data.get(stem, [])
    if c.exists():
        with c.open(encoding="utf-8", newline="") as f:
            return list(csv.DictReader(f))
    raise FileNotFoundError(f"No {stem}.json or {stem}.csv in {data_dir}")


def parse_restaurant(r: dict) -> dict:
    return dict(
        id=str(r["id"]).strip(),
        name=str(r["name"]).strip(),
        cuisine=str(r.get("cuisine", "")).strip(),
        city=normalise_city(str(r.get("city", ""))),
        lat=float(r["lat"]),
        lng=float(r["lng"]),
        rating=float(r.get("rating", 0)),
        open=_bool(r.get("is_open", True)),
        open_hours=str(r.get("open_hours") or "").strip(),
        price_band=int(float(r.get("price_band") or 2)),
        description=str(r.get("description") or ""),
    )


def parse_dish(d: dict, cuisine: str) -> dict:
    veg_type = str(d["veg_type"]).strip().lower()
    if veg_type not in VEG_TYPES:
        raise ValueError(f"Dish {d.get('id')}: unknown veg_type {veg_type!r}")
    return dict(
        id=str(d["id"]).strip(),
        restaurant_id=str(d["restaurant_id"]).strip(),
        name=str(d["name"]).strip(),
        cuisine=cuisine,  # dishes carry no cuisine; use the restaurant's
        veg_type=veg_type,
        veg=veg_type == "veg",
        jain_friendly=_bool(d.get("jain_friendly", False)),
        spice_level=int(float(d.get("spice_level", 0))),
        allergens=canonical_list(d.get("allergens")),
        price_inr=int(round(float(d["price"]))),
        prep_time_min=int(float(d["prep_minutes"])),
        rating=float(d.get("rating", 0)),
    )


def _parse(data_dir: Path) -> tuple[list[dict], list[dict]]:
    """Read and validate the dataset: (restaurants, dishes) as table rows."""
    restaurants = {r["id"]: r for r in (parse_restaurant(x) for x in _read(data_dir, "restaurants"))}
    raw_dishes = _read(data_dir, "dishes")
    orphans = [str(d["id"]) for d in raw_dishes if str(d["restaurant_id"]).strip() not in restaurants]
    if orphans:
        raise ValueError(f"{len(orphans)} dishes point at unknown restaurants, e.g. {orphans[:3]}")
    dishes = [parse_dish(d, restaurants[str(d["restaurant_id"]).strip()]["cuisine"]) for d in raw_dishes]

    # Restaurant prep time for search ETAs: the median prep time of its dishes.
    preps: dict[str, list[int]] = {}
    for d in dishes:
        preps.setdefault(d["restaurant_id"], []).append(d["prep_time_min"])
    for rid, r in restaurants.items():
        r["prep_time_min"] = round(statistics.median(preps.get(rid, [20])))

    return list(restaurants.values()), dishes


def _write(s: Session, restaurants: list[dict], dishes: list[dict]) -> None:
    """Insert new rows and update existing ones in bulk: row by row takes minutes on a remote database."""
    for model, rows in ((Restaurant, restaurants), (Dish, dishes)):
        have = set(s.scalars(select(model.id)))
        new = [r for r in rows if r["id"] not in have]
        old = [r for r in rows if r["id"] in have]
        if new:
            s.execute(insert(model), new)
        if old:
            s.execute(update(model), old)


def load(data_dir: Path = DEFAULT_DATA_DIR) -> tuple[int, int]:
    """Upsert restaurants and dishes. Idempotent. Returns (restaurants, dishes) loaded."""
    restaurants, dishes = _parse(data_dir)
    create_all()
    with session_scope() as s:
        _write(s, restaurants, dishes)
    return len(restaurants), len(dishes)


def ensure_seeded() -> None:
    """Create the tables and load the dataset if the restaurants table is empty.

    Several copies of the API can start at once on a serverless host, so on Postgres one of them does this
    while the others wait, then find it done. The lock ends with the transaction."""
    with session_scope() as s:
        if s.get_bind().dialect.name == "postgresql":
            s.execute(text("SELECT pg_advisory_xact_lock(:key)"), {"key": SEED_LOCK})
        Base.metadata.create_all(s.connection())
        if s.scalar(select(Restaurant.id).limit(1)) is None:
            _write(s, *_parse(DEFAULT_DATA_DIR))


if __name__ == "__main__":
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_DATA_DIR
    n_r, n_d = load(path)
    print(f"Loaded {n_r} restaurants and {n_d} dishes from {path}")
