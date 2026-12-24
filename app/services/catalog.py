"""Restaurant search and menus."""

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.db.models import Dish, Restaurant, User
from app.schemas.tools import GetMenuOutput, MenuDish, RestaurantSummary, SearchRestaurantsOutput
from app.services import geo
from app.services.allergens import dish_allergens
from app.services.cart import cart_eta
from app.services.errors import NotFound
from app.services.guardrails import contains_egg, dish_violations


def _dish_matches(d: Dish, *, veg_only: bool, max_price: int | None, min_spice: int | None,
                  max_spice: int | None, dish_query: str | None) -> bool:
    if veg_only and not d.veg:
        return False
    if max_price is not None and d.price_inr > max_price:
        return False
    if min_spice is not None and d.spice_level < min_spice:
        return False
    if max_spice is not None and d.spice_level > max_spice:
        return False
    if dish_query and dish_query.lower() not in f"{d.name} {d.cuisine}".lower():
        return False
    return True


def restaurant_eta(user: User, r: Restaurant) -> tuple[float, int]:
    dist = geo.road_distance_km(user.lat, user.lng, r.lat, r.lng)
    return round(dist, 2), geo.eta_minutes(r.prep_time_min, dist)


def search_restaurants(db: Session, user: User, *, query: str | None = None, cuisine: str | None = None,
                       veg_only: bool = False, max_price: int | None = None, min_rating: float | None = None,
                       max_eta_min: int | None = None, min_spice: int | None = None,
                       max_spice: int | None = None, open_now_only: bool = False, city: str | None = None,
                       limit: int = 20, include_unsuitable: bool = False) -> SearchRestaurantsOutput:
    """`include_unsuitable` also lists restaurants whose matching dishes all break the user's diet or allergens, last and
    with a count of 0 (the web app's Browse page)."""
    city = geo.normalise_city(city or user.city)
    rows = db.scalars(
        select(Restaurant).where(Restaurant.city == city).options(selectinload(Restaurant.dishes))
    ).all()

    dish_filters = dict(veg_only=veg_only, max_price=max_price, min_spice=min_spice, max_spice=max_spice,
                        dish_query=None)
    results: list[RestaurantSummary] = []
    for r in rows:
        if cuisine and cuisine.lower() not in r.cuisine.lower():
            continue
        if min_rating is not None and r.rating < min_rating:
            continue
        if open_now_only and not r.open:
            continue
        dist, eta = restaurant_eta(user, r)
        if max_eta_min is not None and eta > max_eta_min:
            continue
        q = (query or "").strip().lower()
        # Only dishes this user can actually order (diet + allergens), so search agrees with get_menu.
        matching = [d for d in r.dishes if _dish_matches(d, **dish_filters)]
        if not include_unsuitable:
            matching = [d for d in matching if not dish_violations(user, d)]
        if max_eta_min is not None:  # a slow dish can take longer than the restaurant's usual time
            matching = [d for d in matching if cart_eta(user, r, [d]) <= max_eta_min]
        if q:
            name_hit = q in r.name.lower() or q in r.cuisine.lower()
            dish_hits = [d for d in matching if q in f"{d.name} {d.cuisine}".lower()]
            if not name_hit and not dish_hits:
                continue
            if not name_hit:
                matching = dish_hits
        if not matching:
            continue  # nothing on this menu is safe for the user (or matches the filters)
        if include_unsuitable:
            matching = [d for d in matching if not dish_violations(user, d)]
        results.append(RestaurantSummary(
            restaurant_id=r.id, name=r.name, cuisine=r.cuisine, city=r.city, rating=r.rating, is_open=r.open,
            open_hours=r.open_hours, price_band=r.price_band,
            distance_km=dist, eta_min=eta,
            cheapest_dish_inr=min((d.price_inr for d in matching), default=None),
            matching_dish_count=len(matching), description=r.description,
        ))
    # Open first, then faster, then better rated.
    results.sort(key=lambda x: (not x.is_open, not x.matching_dish_count, x.eta_min, -x.rating))
    total = len(results)
    results = results[:limit]
    return SearchRestaurantsOutput(city=city, count=len(results), total_matches=total, restaurants=results)


def get_menu(db: Session, user: User, restaurant_id: str, *, veg_only: bool = False,
             max_price: int | None = None, min_spice: int | None = None, max_spice: int | None = None,
             dish_query: str | None = None, include_unsafe: bool = False) -> GetMenuOutput:
    r = db.get(Restaurant, restaurant_id)
    if r is None:
        raise NotFound(f"Restaurant {restaurant_id}")
    _, eta = restaurant_eta(user, r)
    dishes: list[MenuDish] = []
    hidden = 0
    for d in sorted(r.dishes, key=lambda d: d.id):
        if not _dish_matches(d, veg_only=veg_only, max_price=max_price, min_spice=min_spice,
                             max_spice=max_spice, dish_query=dish_query):
            continue
        v = dish_violations(user, d)
        if v and not include_unsafe:
            hidden += 1
            continue
        dishes.append(MenuDish(
            dish_id=d.id, name=d.name, cuisine=d.cuisine, veg_type=d.veg_type, veg=d.veg, jain_friendly=d.jain_friendly,
            contains_egg=contains_egg(d), spice_level=d.spice_level, allergens=dish_allergens(d),
            price_inr=d.price_inr, prep_time_min=d.prep_time_min, eta_min=cart_eta(user, r, [d]), rating=d.rating,
            safe_for_user=not v, blocked_reasons=[m for _, m in v],
        ))
    return GetMenuOutput(restaurant_id=r.id, restaurant_name=r.name, is_open=r.open, eta_min=eta,
                         description=r.description, dishes=dishes, hidden_unsafe_count=hidden)
