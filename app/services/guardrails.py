"""Guardrails enforced in code. The model never decides these.

dish_violations() is the per-dish check (allergens + diet). validate_cart() (Day 3) builds on it
and adds budget and the high-value threshold; it is called from add_to_cart, preview_order and
place_order.
"""

import re

from app.db.models import Dish, User
from app.services.allergens import blocked_by

_MEAT_WORDS = re.compile(
    r"\b(chicken|mutton|lamb|goat|beef|pork|bacon|ham|fish|prawn|prawns|shrimp|crab|lobster|keema|"
    r"seekh|meat|turkey|duck|salami|pepperoni|sausage|tuna|salmon|squid|kheema|nalli|gosht)\b",
    re.IGNORECASE,
)


def contains_egg(dish: Dish) -> bool:
    return "egg" in (dish.allergens or []) or bool(re.search(r"\b(egg|eggs|omelette|omelet|anda)\b", dish.name, re.I))


def contains_meat(dish: Dish) -> bool:
    """Non-veg for a reason other than egg. If veg is false and there is no egg, assume meat."""
    if dish.veg:
        return False
    return bool(_MEAT_WORDS.search(dish.name)) or not contains_egg(dish)


def diet_violation(diet: str, dish: Dish) -> str | None:
    egg, meat = contains_egg(dish), contains_meat(dish)
    if diet == "nonveg":
        return None
    if diet == "eggetarian":
        return f"'{dish.name}' contains meat or fish (eggetarian diet)" if meat else None
    if diet == "veg":
        if meat or not dish.veg:
            return f"'{dish.name}' is not vegetarian"
        if egg:
            return f"'{dish.name}' contains egg (vegetarian diet)"
        return None
    if diet == "jain":
        if meat or egg or not dish.veg:
            return f"'{dish.name}' is not vegetarian (Jain diet)"
        if not dish.jain_friendly:
            return f"'{dish.name}' is not Jain-friendly"
        return None
    return f"unknown diet '{diet}'"  # fail closed


def dish_violations(user: User, dish: Dish) -> list[tuple[str, str]]:
    """List of (kind, message) for one dish against the user's profile. Empty means safe."""
    out: list[tuple[str, str]] = []
    hits = sorted(blocked_by(user.allergens) & set(dish.allergens or []))
    for a in hits:
        out.append(("allergen", f"'{dish.name}' contains {a}, which you are allergic to"))
    d = diet_violation(user.diet, dish)
    if d:
        out.append(("diet", d))
    return out
