"""Search without the model, for when Gemini's free requests for the day are used up.

Code picks out only what it can be sure of: a dish, cuisine or restaurant from the catalogue, a time, how
spicy, vegetarian, and what to leave out. The reply always says exactly what was searched for, so a word that wasn't
understood can't pass as a match. It never touches the cart: the user presses Add. The search itself is the ordinary
search_restaurants tool, with the user's diet and allergies enforced as always.
"""

import re
from dataclasses import dataclass, field

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agent.confirm import asks_to_cancel, asks_to_edit
from app.db.models import Dish, Restaurant, User
from app.schemas.tools import MenuDish
from app.services.allergens import CANONICAL, USER_ONLY, blocked_by, resolve

WHY = "My free AI requests for today are used up"
HELP = (f"{WHY}, so for now I can only search. Tell me a dish, a cuisine or a price, like \"biryani under 300\". You can "
        "change and order your cart in the cart panel, and track or cancel orders under Orders.")

# Parts of names that say nothing about the food.
_GENERIC = {"food", "special", "regular", "large", "combo", "house", "point", "corner", "kitchen", "express", "junction", "company",
            "hub", "place", "free", "and", "the", "for", "veg"}
_ALIASES = {"dessert": "desserts", "sweet": "desserts", "sweets": "desserts", "meetha": "desserts", "light": "healthy",
            "chawal": "rice", "murgh": "chicken", "machli": "fish", "anda": "egg"}
_NOT_FOOD = {"more", "over", "above", "too", "very", "less", "now", "sure", "only", "limit", "budget", "price", "problem", "rush",
             "hurry", "idea", "the", "a", "an", "that", "this", "it", "want", "need", "one",
             "am", "im", "get", "give", "show", "make", "keep", "please", "find", "order", "add", "just"}
# Asking for food without naming any: everything open is a fair answer.
_ANY_FOOD = {"food", "restaurant", "restaurants", "lunch", "dinner", "breakfast", "snack", "snacks", "meal", "eat", "hungry", "jain",
             "khana", "bhookh"}
_JAIN_ALREADY = {"onion", "onions", "garlic", "potato", "potatoes", "meat"}  # a jain profile never gets these
_MILD = re.compile(r"\b(?:(?:not|less|no|non)[ -](?:(?:too|very|so) )?(?:spicy|spice|hot)|mild|without spice)\b", re.I)
_SPICY = re.compile(r"\b(?:spicy|spicier|teekha|tikha|masaledar)\b", re.I)
_VEG = re.compile(r"(?<!non)(?<!non[ -])\b(?:veg|vegetarian|shakahari)\b", re.I)
_MINUTES = re.compile(r"\b(\d{1,3})\s*-?\s*min(?:ute)?s?\b", re.I)
_ITEM = r"[a-z]+(?:[ -](?!(?:and|or|nor)\b)[a-z]+)?"
_WITHOUT = re.compile(rf"\b(?:no|not|without|except|avoid|bina|allerg(?:ic|y) to|(?:don'?t|do not|can'?t|cannot) (?:want|like|eat|have))"
                      rf"\s+(?:any |to )?({_ITEM}(?:\s*(?:,|/|&|\bor\b|\band\b|\bnor\b)\s*{_ITEM})*)", re.I)
_FREE = re.compile(r"\b([a-z]+)[ -]free\b", re.I)
_ORDERS = re.compile(r"\b(?:track|status|where(?:'s| is)|my (?:last |latest )?order|remove|usual|reorder|last time)\b", re.I)


@dataclass
class Asked:
    args: dict  # for search_restaurants
    city: str
    leave_out: list[str] = field(default_factory=list)  # the user's words that can be checked
    unchecked: list[str] = field(default_factory=list)  # ... and those that can't

    def in_words(self) -> str:
        a = self.args
        out = [a["query"]] if a.get("query") else []
        out += ["vegetarian"] if a.get("veg_only") else []
        out += ["spicy"] if a.get("min_spice") else ["mild"] if a.get("max_spice") is not None else []
        out += [f"up to ₹{a['max_price']:,}"] if a.get("max_price") else []
        out += [f"within {a['max_eta_min']} minutes"] if a.get("max_eta_min") else []
        out += [f"without {' or '.join(self.leave_out)}"] if self.leave_out else []
        return ", ".join(out) or "everything open now"

    def allows(self, d: MenuDish) -> bool:
        name = d.name.lower()
        return not (blocked_by(self.leave_out) & set(d.allergens)
                    or any(re.search(rf"\b{re.escape(w)}", name) for w in self.leave_out))


def _tokens(text: str) -> list[str]:
    return re.findall(r"[a-z]+", text.lower())


def _known(word: str, vocabulary: set[str]) -> str | None:
    word = _ALIASES.get(word, word)
    return next((w for w in (word, word.removesuffix("s"), word.removesuffix("es")) if w in vocabulary and w not in _GENERIC), None)


def understand(db: Session, user: User, message: str, limit: int | None) -> Asked | None:
    """What to search for, or None when the message isn't plainly a food request."""
    if asks_to_cancel(message) or asks_to_edit(message) or _ORDERS.search(message):
        return None
    # Every city's food: "nothing matches desserts" is a better answer than not knowing the word.
    foods = {f"{name} {cuisine}".lower() for name, cuisine in db.execute(select(Dish.name, Dish.cuisine).distinct())}
    foods |= {c.lower() for c in db.scalars(select(Restaurant.cuisine).distinct())}
    vocabulary = {w for f in foods for w in _tokens(f) if len(w) > 2}

    args: dict = {}
    text = message.lower()
    if _MILD.search(text):
        args["max_spice"] = 1
        text = _MILD.sub(" ", text)
    elif _SPICY.search(text):
        args["min_spice"] = 3
    if _VEG.search(text):
        args["veg_only"] = True
    if m := _MINUTES.search(text):
        args["max_eta_min"] = max(1, int(m[1]))
    if limit is not None:
        args["max_price"] = limit

    leave_out, unchecked = [], []
    for phrase in [m[1] for m in _WITHOUT.finditer(text)] + [m[1] for m in _FREE.finditer(text)]:
        pieces = re.split(r"\s*(,|/|&|\bor\b|\band\b|\bnor\b)\s*", phrase)
        for i in range(0, len(pieces), 2):
            words = _tokens(pieces[i])
            hits = [w for w in words if resolve(w) <= {*CANONICAL, *USER_ONLY} or _known(w, vocabulary)]
            if hits:
                leave_out += hits
            elif i and pieces[i - 1] == ",":
                break  # "no peanuts, I am vegetarian": the list ended at the comma
            elif words and len(words[0]) > 2 and words[0] not in _NOT_FOOD \
                    and not (user.diet == "jain" and words[0] in _JAIN_ALREADY):
                unchecked.append(words[0])
    text = _FREE.sub(" ", _WITHOUT.sub(" ", text))

    named = [n for n in db.scalars(select(Restaurant.name).where(Restaurant.city == user.city)) if n.lower() in text]
    if named:
        args["query"] = max(named, key=len)
    else:
        terms = [w for w in (_known(t, vocabulary) for t in _tokens(text)) if w]
        phrases = [" ".join(terms[i:j]) for i in range(len(terms)) for j in range(i + 1, len(terms) + 1)]
        phrases = [p for p in phrases if any(p in f for f in foods)]
        if phrases:
            args["query"] = max(phrases, key=lambda p: p.count(" "))  # the longest; the first of equals
    if not args and not leave_out and not _ANY_FOOD & set(_tokens(message)):
        return None
    return Asked(args, user.city, list(dict.fromkeys(leave_out)), list(dict.fromkeys(unchecked)))


def keep(asked: Asked, dishes: dict[str, list[MenuDish]]) -> dict[str, list[MenuDish]]:
    """Each restaurant's dishes that are what was asked for. When none carries the word (the restaurant's own name or
    cuisine matched, or these are only the closest options), all that aren't to be left out."""
    out = {}
    for rid, ds in dishes.items():
        ds = [d for d in ds if asked.allows(d)]
        q = asked.args.get("query", "").lower()
        ds = [d for d in ds if q in f"{d.name} {d.cuisine}".lower()] or ds
        if ds:
            out[rid] = ds
    return out


def reply(asked: Asked, found: bool, closest: bool) -> str:
    what = asked.in_words()
    if found:
        out = [f"{WHY}, so this is a plain search in {asked.city} for: {what}."]
    elif closest:
        out = [f"{WHY}, so I did a plain search in {asked.city}. Nothing open that you can order matches: {what}. These are the closest options."]
    else:
        out = [f"{WHY}, so I did a plain search in {asked.city}. Nothing open that you can order matches: {what}. Try another dish, or a higher price."]
    if asked.unchecked:
        out.append(f"I couldn't check for {' or '.join(asked.unchecked)}, so ask the restaurant about that.")
    if found or closest:
        out.append("Press Add on a dish to put it in your cart, then order from the cart panel.")
    return " ".join(out)
