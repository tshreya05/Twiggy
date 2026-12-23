"""Allergen vocabulary: one place that turns any spelling into canonical names.

Canonical names follow the team dataset (dairy, gluten, soy, peanut, tree_nut, egg, shellfish), plus "fish",
which the dataset doesn't label, so it is read from the dish name (dish_allergens).
"nuts" is accepted from users only: it means "any nut" and blocks both peanut and tree_nut.

An allergy we have no data on (sesame, mustard) can't be enforced. It is kept as written and reported by
unchecked(), so the user is told instead of being left to assume they are protected.
"""

import re

from app.db.models import Dish

CANONICAL = ("dairy", "gluten", "soy", "peanut", "tree_nut", "egg", "shellfish", "fish")
USER_ONLY = ("nuts",)

_TERMS = {
    "peanut": "peanut peanuts groundnut groundnuts moongphali",
    "tree_nut": "treenut treenuts cashew cashews kaju almond almonds badam walnut walnuts akhrot pistachio "
                "pistachios pista hazelnut hazelnuts pecan pecans macadamia",
    "nuts": "nut nuts",
    "dairy": "dairy milk lactose casein whey paneer cheese butter buttermilk ghee cream curd dahi yogurt yoghurt",
    "gluten": "gluten wheat maida atta barley rye semolina rava sooji",
    "egg": "egg eggs",
    "soy": "soy soya soybean soybeans tofu",
    "shellfish": "shellfish prawn prawns shrimp shrimps crab crabs lobster lobsters crustacean crustaceans",
    "fish": "fish",
}
_WORDS = {word: name for name, words in _TERMS.items() for word in words.split()}

# Phrases that don't mean what their separate words do.
_PHRASES = {
    "tree nut": {"tree_nut"}, "tree nuts": {"tree_nut"},
    "peanut butter": {"peanut"}, "almond milk": {"tree_nut"}, "cashew milk": {"tree_nut"}, "soy milk": {"soy"},
    "coconut milk": {"coconut"},
    "shell fish": {"shellfish"},
    "seafood": {"fish", "shellfish"}, "sea food": {"fish", "shellfish"},
}
_PHRASE = re.compile(r"\b(" + "|".join(sorted(_PHRASES, key=len, reverse=True)) + r")\b")

# What a user's declared allergy blocks.
_BLOCKS = {"nuts": {"peanut", "tree_nut"}}

_FISH_NAME = re.compile(r"\b(fish|pomfret|surmai|rohu|hilsa|ilish|bangda|mackerel|salmon|tuna|basa|sardines?|"
                        r"anchov(?:y|ies))\b", re.I)


def resolve(name: str) -> set[str]:
    """Canonical names for an allergy in the user's own words: "cashew nuts" -> {tree_nut}, "milk and eggs" ->
    {dairy, egg}. Words we don't know come back unchanged ("sesame" -> {sesame})."""
    key = " ".join(re.sub(r"[_\-]", " ", str(name).lower()).split())
    out: set[str] = set()

    def take(m: re.Match) -> str:
        out.update(_PHRASES[m.group(1)])
        return " "

    rest = _PHRASE.sub(take, key)
    out |= {_WORDS[w] for w in re.findall(r"\w+", rest) if w in _WORDS}
    if out & {"peanut", "tree_nut"}:
        out.discard("nuts")  # "cashew nuts" names one kind; it isn't "any nut"
    return out or {key.replace(" ", "_")}


def canonical_list(names) -> list[str]:
    """Normalise a list or a ';'/','-separated string of allergens. Sorted, de-duplicated."""
    if names is None:
        return []
    if isinstance(names, str):
        parts = names.replace(",", ";").split(";")
    else:
        parts = list(names)
    return sorted({c for p in parts if str(p).strip() for c in resolve(p)})


def blocked_by(user_allergens) -> set[str]:
    """Dish allergens a user must never receive."""
    out: set[str] = set()
    for a in canonical_list(user_allergens):
        out |= _BLOCKS.get(a, {a})
    return out


def dish_allergens(dish: Dish) -> list[str]:
    """The dataset's allergens for a dish, plus "fish" when a non-veg dish is named after one."""
    out = set(dish.allergens or [])
    if dish.veg_type == "nonveg" and _FISH_NAME.search(dish.name):
        out.add("fish")
    return sorted(out)


def unchecked(user_allergens) -> list[str]:
    """The user's allergies that no dish data covers, so nothing can be blocked for them."""
    return [a for a in canonical_list(user_allergens) if a not in CANONICAL and a not in USER_ONLY]


def unchecked_warning(user_allergens) -> str:
    """A sentence to add to a message, or "" when every allergy is checked."""
    names = ", ".join(a.replace("_", " ") for a in unchecked(user_allergens))
    return (f" Warning: Twiggy has no data on this allergy and can't check for {names}. Ask the restaurant before "
            f"ordering.") if names else ""
