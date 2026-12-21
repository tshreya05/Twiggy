"""Allergen vocabulary: one place that turns any spelling into a canonical name.

Canonical names follow the team dataset: dairy, gluten, soy, peanut, tree_nut, egg, shellfish.
"nuts" is accepted from users only: it means "any nut" and blocks both peanut and tree_nut.
"""

CANONICAL = ("dairy", "gluten", "soy", "peanut", "tree_nut", "egg", "shellfish")
USER_ONLY = ("nuts",)

_SYNONYMS = {
    "peanuts": "peanut", "groundnut": "peanut", "groundnuts": "peanut", "moongphali": "peanut",
    "tree nut": "tree_nut", "tree nuts": "tree_nut", "treenut": "tree_nut", "treenuts": "tree_nut",
    "cashew": "tree_nut", "cashews": "tree_nut", "almond": "tree_nut", "almonds": "tree_nut",
    "walnut": "tree_nut", "walnuts": "tree_nut", "pistachio": "tree_nut", "pistachios": "tree_nut",
    "nut": "nuts", "nuts": "nuts",
    "milk": "dairy", "lactose": "dairy", "paneer": "dairy", "cheese": "dairy", "butter": "dairy",
    "ghee": "dairy", "cream": "dairy", "curd": "dairy", "yogurt": "dairy",
    "wheat": "gluten", "maida": "gluten",
    "eggs": "egg",
    "soya": "soy", "soybean": "soy", "soybeans": "soy",
    "seafood": "shellfish", "prawn": "shellfish", "prawns": "shellfish", "shrimp": "shellfish",
    "crab": "shellfish", "lobster": "shellfish", "crustacean": "shellfish", "crustaceans": "shellfish",
}

# What a user's declared allergy blocks.
_BLOCKS = {"nuts": {"peanut", "tree_nut"}}


def canonical(name: str) -> str:
    key = " ".join(str(name).strip().lower().replace("_", " ").replace("-", " ").split())
    return _SYNONYMS.get(key, key.replace(" ", "_"))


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
