"""Allergen vocabulary: one place that turns any spelling into a canonical name.

Canonical names follow the dataset: peanut, nuts, dairy, gluten, egg, soy, fish, shellfish.
"""

CANONICAL = ("peanut", "nuts", "dairy", "gluten", "egg", "soy", "fish", "shellfish", "sesame")

_SYNONYMS = {
    "peanuts": "peanut", "groundnut": "peanut", "groundnuts": "peanut", "moongphali": "peanut",
    "nut": "nuts", "tree nut": "nuts", "tree nuts": "nuts", "treenuts": "nuts",
    "cashew": "nuts", "cashews": "nuts", "almond": "nuts", "almonds": "nuts",
    "walnut": "nuts", "walnuts": "nuts", "pistachio": "nuts", "pistachios": "nuts",
    "milk": "dairy", "lactose": "dairy", "paneer": "dairy", "cheese": "dairy", "butter": "dairy",
    "ghee": "dairy", "cream": "dairy", "curd": "dairy", "yogurt": "dairy",
    "wheat": "gluten", "maida": "gluten",
    "eggs": "egg",
    "soya": "soy", "soybean": "soy", "soybeans": "soy",
    "seafood": "shellfish", "prawn": "shellfish", "prawns": "shellfish", "shrimp": "shellfish",
    "crab": "shellfish", "lobster": "shellfish", "crustacean": "shellfish", "crustaceans": "shellfish",
    "sesame seeds": "sesame", "til": "sesame",
}

# What a user's declared allergy blocks. Conservative: someone who says "nuts"
# is also kept away from peanuts, because people often mean both.
_BLOCKS = {"nuts": {"nuts", "peanut"}}


def canonical(name: str) -> str:
    key = " ".join(name.strip().lower().replace("_", " ").replace("-", " ").split())
    return _SYNONYMS.get(key, key)


def canonical_list(names) -> list[str]:
    """Normalise a list or a ';'/','-separated string of allergens. Sorted, de-duplicated."""
    if names is None:
        return []
    if isinstance(names, str):
        parts = names.replace(",", ";").split(";")
    else:
        parts = list(names)
    return sorted({canonical(p) for p in parts if str(p).strip()})


def blocked_by(user_allergens) -> set[str]:
    """Dish allergens a user must never receive."""
    out: set[str] = set()
    for a in canonical_list(user_allergens):
        out |= _BLOCKS.get(a, {a})
    return out
