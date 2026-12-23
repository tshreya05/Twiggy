"""One cart makes one order, even when several valid confirmations for it are used at the same moment."""

from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

import pytest
from sqlalchemy import func, select

from app.db.models import Order, User
from app.db.session import session_scope
from app.services import orders as order_service
from app.services.auth import verify_token
from app.services.cart import add_to_cart
from app.services.errors import TwiggyError

CALLS = 4


def _place_together(user_id: str, confirmation_ids: list[str]) -> list[str]:
    start = Barrier(len(confirmation_ids))

    def place(confirmation_id: str) -> str:
        start.wait(timeout=10)
        try:
            with session_scope() as db:
                order_service.place_order(db, db.get(User, user_id), confirmation_id)
            return "PLACED"
        except TwiggyError as e:
            return e.code

    with ThreadPoolExecutor(len(confirmation_ids)) as pool:
        return list(pool.map(place, confirmation_ids))


@pytest.mark.parametrize("same_confirmation, refusal", [(False, "CART_CHANGED"), (True, "CONFIRMATION_USED")])
def test_simultaneous_places_make_one_order(make_token, same_confirmation, refusal):
    for _ in range(5):  # a race: give it several chances to go wrong
        user_id = verify_token(make_token(diet="veg", allergens=[], city="Pune", budget=1000))
        with session_scope() as db:
            user = db.get(User, user_id)
            add_to_cart(db, user, "D2208")
            ids = [order_service.preview_order(db, user).confirmation_id for _ in range(CALLS)]
        outcomes = _place_together(user_id, ids[:1] * CALLS if same_confirmation else ids)
        assert sorted(outcomes) == sorted(["PLACED"] + [refusal] * (CALLS - 1))
        with session_scope() as db:
            assert db.scalar(select(func.count()).select_from(Order).where(Order.user_id == user_id)) == 1
