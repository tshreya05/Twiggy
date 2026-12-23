"""The spending limit in the user's own words ("under 300"). Code reads and enforces it, so it holds even when the
model forgets to pass it to a tool. It lasts for the conversation, until an order is placed, the user gives a new
limit, names the higher amount ("₹184 is fine"), or drops it ("any price")."""

import re

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agent.confirm import is_affirmative, parse_amount
from app.db.models import Dish, User
from app.services.cart import cart_view

_NUM = r"(?P<{}>\d[\d,]*)(?!\d)"
_CUR = r"(?P<{}>₹|rs\.?|inr|rupees?)?\s*"
_BEFORE = (r"\b(?:under|below|within|less than|cheaper than|(?:not|no) (?:more than|over|above)|at most|up ?to|"
           r"max(?:imum)?(?: of)?|budget(?: is| of|:)?|limit(?: is| of|:)?)\s*")
_AFTER = (r"\s*(?:(?P<c3>₹|rs\.?|inr|rupees?|रुपये|रुपए)\s*)?(?:or less|or under|max(?:imum)?\b|tak\b|ke andar|"
          r"se kam|के अंदर|से कम|तक)")
_LIMIT = re.compile(f"{_BEFORE}{_CUR.format('c1')}{_NUM.format('n1')}(?P<c1b>\\s*(?:rs\\b|rupees?|inr|रुपये|रुपए))?"
                    f"|{_CUR.format('c2')}{_NUM.format('n2')}{_AFTER}", re.I)
# "under 30 minutes" isn't money, and "under 200 each" isn't a limit on the whole order.
_NOT_TOTAL = re.compile(r"\s*-?\s*(?:rs\b|rupees?|inr)?\s*(?:min|hour|hr|km|k?cal|gram|gm|g\b|people|person|items?|dish|plates?|"
                        r"portions?|pieces?|each|per|a head|a plate|मिनट)", re.I)
_DROPPED = re.compile(r"\b(?:no (?:price |spending |budget )?(?:limit|budget)|any (?:price|budget)|(?:forget|ignore|drop) the "
                      r"(?:limit|budget|price)|(?:price|budget|limit|cost) (?:doesn'?t|does not) matter)\b", re.I)
_SMALLEST = 50  # a bare number below this is more likely a time or a count than rupees


def stated_limit(message: str) -> int | None:
    """The most the user wants to spend on the order, or None when the message gives no limit."""
    for m in _LIMIT.finditer(message):
        n = int((m["n1"] or m["n2"]).replace(",", ""))
        if _NOT_TOTAL.match(message, m.end()):
            continue
        if n >= _SMALLEST or any(m[c] for c in ("c1", "c1b", "c2", "c3")):
            return n
    return None


def drops_limit(message: str) -> bool:
    return bool(_DROPPED.search(message))


def accepted_amount(message: str) -> int | None:
    """The amount in a clear yes to one ("yes, ₹184 is fine", "₹184 is ok"), else None."""
    amount = parse_amount(message)
    agrees = is_affirmative(message) or is_affirmative(re.sub(r"\b(fine|chalega|works)\b", "ok", message, flags=re.I))
    return amount if agrees and amount is not None and amount >= _SMALLEST else None


def names_amount(message: str, amount: int) -> bool:
    """The user wrote this exact amount ("yes, ₹184 is fine")."""
    return any(int(n.replace(",", "")) == amount for n in re.findall(r"\d[\d,]*", message))


def totals(db: Session, user: User, adds: list[dict]) -> tuple[int, int]:
    """(cart total now, cart total after these add_to_cart calls). All of a step's calls count together, so a swap
    is judged by its result and not by the moment when both dishes are in the cart."""
    view = cart_view(db, user)
    quantity = {i.dish_id: i.quantity for i in view.items}
    for a in adds:
        if a.get("clear_cart_first"):
            quantity.clear()
        dish, n = str(a.get("dish_id", "")), int(a.get("quantity", 1))
        quantity[dish] = n if a.get("mode") == "set" else quantity.get(dish, 0) + n
    prices = dict(db.execute(select(Dish.id, Dish.price_inr).where(Dish.id.in_(quantity))).all())
    return view.total_inr, sum(prices.get(d, 0) * n for d, n in quantity.items())
