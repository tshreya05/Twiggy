"""What Genie gets on top of a restaurant search, so one search is usually enough to choose a dish.

- the best few dishes at each open restaurant found (always from get_menu, so only dishes safe for the user);
- when nothing open matched, the closest open restaurants, clearly marked as not a match.

Only Genie uses this: the MCP tools and their outputs are unchanged. Filters the user cares about (price,
veg, spice, ETA, rating) are never loosened, only the words searched for.
"""

import re

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.db.models import Restaurant, User
from app.schemas.tools import MenuDish, RestaurantSummary
from app.services import catalog
from app.services.cart import cart_eta

DISHES_EACH = 3
RESTAURANTS = 8
DISH_FILTERS = ("veg_only", "max_price", "min_spice", "max_spice")
SEARCH_FILTERS = (*DISH_FILTERS, "min_rating", "max_eta_min", "city")
_SIZE = re.compile(r"\s*\([^)]*\)\s*$")


def _words(text: str) -> list[str]:
    return list(dict.fromkeys(w for w in re.findall(r"[a-z]+", text.lower()) if len(w) >= 3))


def _hits(words: list[str], text: str) -> int:
    """How many of the words start a word in the text ("egg" is not a hit in "Veg Fried Rice")."""
    return sum(bool(re.search(rf"\b{w}", text.lower())) for w in words)


def _already_enforced(user: User, words: list[str]) -> bool:
    """True when the words only name the user's own diet or allergies ("jain food", "gluten free"). No dish is
    called that, but every result already respects it."""
    own = {"food", "meal", "dish", "dishes", "free", *_words(" ".join(user.allergens or []).replace("_", " "))}
    own |= {"jain": {"jain", "veg", "vegetarian"}, "veg": {"veg", "vegetarian"},
            "eggetarian": {"eggetarian"}}.get(user.diet, set())
    return bool(words) and set(words) <= own


def dish_etas(db: Session, user: User, restaurant_id: str) -> dict[str, int]:
    """Delivery time if just this dish is ordered: what the order preview will say. A slow dish takes longer than
    the restaurant's usual time."""
    r = db.get(Restaurant, restaurant_id)
    return {d.id: cart_eta(user, r, [d]) for d in r.dishes} if r else {}


def best_dishes(db: Session, user: User, r: RestaurantSummary, args: dict, words: list[str]) -> list[MenuDish]:
    """The best matches on one menu: most of the words, within the user's budget, then best rated.
    Sizes of the same dish count once."""
    menu = catalog.get_menu(db, user, r.restaurant_id, **{k: args[k] for k in DISH_FILTERS if args.get(k) is not None})
    dishes = menu.dishes
    if args.get("max_eta_min") is not None:
        etas = dish_etas(db, user, r.restaurant_id)
        dishes = [d for d in dishes if etas[d.dish_id] <= args["max_eta_min"]]
    ranked = sorted(dishes, key=lambda d: (-_hits(words, f"{d.name} {d.cuisine}"),
                                                d.price_inr > user.default_budget_inr, -d.rating, d.price_inr))
    out: dict[str, MenuDish] = {}
    for d in ranked:
        out.setdefault(_SIZE.sub("", d.name), d)
        if len(out) == DISHES_EACH:
            break
    return list(out.values())


def _closest(db: Session, user: User, args: dict, words: list[str], cuisine: str | None) -> list[RestaurantSummary]:
    """Open restaurants nearest to what was asked: sharing its words, else the same cuisine, else any."""
    filters = {k: args[k] for k in SEARCH_FILTERS if args.get(k) is not None}
    score: dict[str, int] = {}
    found: dict[str, RestaurantSummary] = {}
    for w in words[:5]:
        for r in catalog.search_restaurants(db, user, query=w, open_now_only=True, limit=50, **filters).restaurants:
            names = [f"{d.name} {d.cuisine}" for d in best_dishes(db, user, r, args, words)]
            best = max((_hits(words, t) for t in [f"{r.name} {r.cuisine}", *names]), default=0)
            if best:
                found[r.restaurant_id], score[r.restaurant_id] = r, best
    if found:
        return sorted(found.values(), key=lambda r: (-score[r.restaurant_id], r.eta_min))[:RESTAURANTS]
    for c in (cuisine, None) if cuisine else (None,):
        rows = catalog.search_restaurants(db, user, cuisine=c, open_now_only=True, limit=RESTAURANTS,
                                          **filters).restaurants
        if rows:
            return rows
    return []


def _nothing_fits(db: Session, user: User, args: dict) -> tuple[str, str | None]:
    """Why even the closest search was empty, so the model can explain it instead of trying more searches.
    Also the id of the cheapest dish over the price limit, when that is what stands in the way."""
    cheapest_id = None
    note = "Nothing else open fits the filters either, so searching for other words will not help: tell the user."
    if args.get("max_price") is not None:
        rest = {k: args[k] for k in SEARCH_FILTERS if k != "max_price" and args.get(k) is not None}
        rows = catalog.search_restaurants(db, user, open_now_only=True, limit=50, **rest).restaurants
        if rows:
            r = min(rows, key=lambda r: r.cheapest_dish_inr)
            menu = catalog.get_menu(db, user, r.restaurant_id,
                                    **{k: v for k, v in rest.items() if k in DISH_FILTERS}).dishes
            d = min((d for d in menu if d.eta_min <= (args.get("max_eta_min") or d.eta_min)),
                    key=lambda d: (d.price_inr, -d.rating))
            cheapest_id = d.dish_id
            note += (f" The cheapest dish they can order costs ₹{d.price_inr}, at {r.name}: {d.name} (dish_id {d.dish_id}, "
                     f"about {d.eta_min} min). It is over their price limit: offer it by name and price, and ask them to "
                     f"reply 'Yes, ₹{d.price_inr} is fine'. After that reply, call add_to_cart with this dish_id; no "
                     f"search is needed.")
    return note, cheapest_id


def extras(db: Session, user: User, args: dict, result: dict) -> dict:
    """{"dishes": {restaurant_id: [MenuDish]}, "etas": {dish_id: minutes}, "closest": [restaurant], "note": str,
    "cheapest_id": a dish over the price limit that the note offers, or None} for a search result."""
    asked = " ".join(str(args[k]) for k in ("query", "cuisine") if args.get(k))
    words = _words(asked)
    rows = [RestaurantSummary(**r) for r in result["restaurants"]]
    open_rows, closest, note = [r for r in rows if r.is_open], [], ""
    cheapest_id = None
    if not rows and _already_enforced(user, words):
        closest = _closest(db, user, args, [], None)
        note = ("Dish names don't say this, but everything in `closest` already fits the user's diet and allergies: "
                "treat them as matches." if closest else "Nothing fits these filters.")
    elif not open_rows:
        closest = _closest(db, user, args, words if not rows else [], rows[0].cuisine if rows else None)
        what = f'"{asked}"' if asked else "these filters"
        note = (f"{rows[0].name if len(rows) == 1 else 'Every match'} is closed now. " if rows
                else f"Nothing this user can order matches {what}. ")
        if not closest:
            more, cheapest_id = _nothing_fits(db, user, args)
            note += more
        else:
            note += ("`closest` lists the nearest open alternatives: they are not what was asked for, so say that. "
                     "Searching again will not find more.")
    show = open_rows or closest
    # One query for every menu below; the session hands get_menu these same objects.
    _menus = db.scalars(select(Restaurant).where(Restaurant.id.in_([r.restaurant_id for r in show]))
                        .options(selectinload(Restaurant.dishes))).all()
    dishes = {r.restaurant_id: best_dishes(db, user, r, args, words) for r in show}
    return {"dishes": dishes, "etas": {i: eta for rid in dishes for i, eta in dish_etas(db, user, rid).items()},
            "closest": closest, "note": note, "cheapest_id": cheapest_id}
