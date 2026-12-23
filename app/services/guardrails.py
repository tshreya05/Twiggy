"""Guardrails enforced in code. The model never decides these.

dish_violations() is the per-dish check (allergens + diet). The cart (services/cart.py) runs it on
add and on every view; preview_order and place_order (services/orders.py) refuse any cart with a
violation, and add the budget and high-value checks.
"""

from app.db.models import Dish, User
from app.services.allergens import blocked_by, dish_allergens

def contains_egg(dish: Dish) -> bool:
    """veg_type 'egg', or an egg allergen (some non-veg dishes list it too)."""
    return dish.veg_type == "egg" or "egg" in (dish.allergens or [])


def contains_meat(dish: Dish) -> bool:
    """Meat, poultry or seafood: the dataset marks these veg_type 'nonveg'."""
    return dish.veg_type == "nonveg"


def diet_violation(diet: str, dish: Dish) -> str | None:
    egg, meat = contains_egg(dish), contains_meat(dish)
    if diet == "nonveg":
        return None
    if diet == "eggetarian":
        return f"'{dish.name}' contains meat or fish (eggetarian diet)" if meat else None
    if diet == "veg":
        if meat:
            return f"'{dish.name}' is not vegetarian"
        if egg:
            return f"'{dish.name}' contains egg (vegetarian diet)"
        return None
    if diet == "jain":
        if meat or egg:
            return f"'{dish.name}' is not vegetarian (Jain diet)"
        if not dish.jain_friendly:
            return f"'{dish.name}' is not Jain-friendly"
        return None
    return f"unknown diet '{diet}'"  # fail closed


def dish_violations(user: User, dish: Dish) -> list[tuple[str, str]]:
    """List of (kind, message) for one dish against the user's profile. Empty means safe."""
    out: list[tuple[str, str]] = []
    hits = sorted(blocked_by(user.allergens) & set(dish_allergens(dish)))
    for a in hits:
        out.append(("allergen", f"'{dish.name}' contains {a}, which you are allergic to"))
    d = diet_violation(user.diet, dish)
    if d:
        out.append(("diet", d))
    return out
