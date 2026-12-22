"""Loading the dataset: repeatable, repairs changed rows, and safe when several copies of the API start at once."""

from concurrent.futures import ThreadPoolExecutor

from sqlalchemy import func, select

from app.data.loader import ensure_seeded, load
from app.db.models import Dish, Restaurant
from app.db.session import session_scope


def _counts():
    with session_scope() as s:
        return tuple(s.scalar(select(func.count()).select_from(m)) for m in (Restaurant, Dish))


def test_loading_again_restores_changed_rows_without_duplicates():
    with session_scope() as s:
        dish = s.get(Dish, "D0001")
        price, dish.price_inr = dish.price_inr, 1
    assert load() == (120, 3000)
    assert _counts() == (120, 3000)
    with session_scope() as s:
        assert s.get(Dish, "D0001").price_inr == price


def test_simultaneous_starts_do_not_clash():
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(lambda _: ensure_seeded(), range(4)))
    assert _counts() == (120, 3000)
