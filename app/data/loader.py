"""Dataset loader. When Twiggy's real dataset arrives, this is the only file that should change.

Accepts restaurants/dishes as JSON lists (preferred) or CSV. Tolerates the shapes we expect
to vary: location as {lat, lng} or flat lat/lng columns; allergens as a list or a
';'-separated string; booleans as true/false/"True"/"yes"/1.

Run:  python -m app.data.loader [DATA_DIR]
"""

import csv
import json
import sys
from pathlib import Path

from sqlalchemy import select

from app.config import REPO_ROOT
from app.db.models import Dish, Restaurant
from app.db.session import create_all, session_scope
from app.services.allergens import canonical_list
from app.services.geo import normalise_city

DEFAULT_DATA_DIR = REPO_ROOT / "data" / "standin"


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
    loc = r.get("location") or {}
    if isinstance(loc, str):  # "lat,lng"
        lat, lng = (float(x) for x in loc.split(","))
    else:
        lat, lng = float(loc.get("lat", r.get("lat"))), float(loc.get("lng", r.get("lng", r.get("lon"))))
    return dict(
        id=str(r["id"]),
        name=str(r["name"]).strip(),
        cuisine=str(r.get("cuisine", "")).strip(),
        city=normalise_city(str(r.get("city", ""))),
        lat=lat,
        lng=lng,
        rating=float(r.get("rating", 0)),
        prep_time_min=int(float(r.get("prep_time_min", 20))),
        open=_bool(r.get("open", True)),
        description=str(r.get("description") or ""),
    )


def parse_dish(d: dict) -> dict:
    return dict(
        id=str(d["id"]),
        restaurant_id=str(d["restaurant_id"]),
        name=str(d["name"]).strip(),
        cuisine=str(d.get("cuisine", "")).strip(),
        veg=_bool(d.get("veg")),
        jain_friendly=_bool(d.get("jain_friendly", False)),
        spice_level=int(float(d.get("spice_level", 0))),
        allergens=canonical_list(d.get("allergens")),
        price_inr=int(round(float(d.get("price_inr", d.get("price"))))),
        prep_time_min=int(float(d.get("prep_time_min", 10))),
        rating=float(d.get("rating", 0)),
    )


def load(data_dir: Path = DEFAULT_DATA_DIR) -> tuple[int, int]:
    """Upsert restaurants and dishes. Idempotent. Returns (restaurants, dishes) loaded."""
    create_all()
    restaurants = [parse_restaurant(r) for r in _read(data_dir, "restaurants")]
    dishes = [parse_dish(d) for d in _read(data_dir, "dishes")]
    known = {r["id"] for r in restaurants}
    orphans = [d["id"] for d in dishes if d["restaurant_id"] not in known]
    if orphans:
        raise ValueError(f"{len(orphans)} dishes point at unknown restaurants, e.g. {orphans[:3]}")

    with session_scope() as s:
        for r in restaurants:
            s.merge(Restaurant(**r))
        s.flush()
        for d in dishes:
            s.merge(Dish(**d))
    return len(restaurants), len(dishes)


def ensure_seeded() -> None:
    """Load the dataset if the restaurants table is empty."""
    create_all()
    with session_scope() as s:
        if s.scalar(select(Restaurant.id).limit(1)) is not None:
            return
    load()


if __name__ == "__main__":
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_DATA_DIR
    n_r, n_d = load(path)
    print(f"Loaded {n_r} restaurants and {n_d} dishes from {path}")
