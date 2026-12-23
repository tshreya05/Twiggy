"""Who the account is ordering for: "me", or someone else with their own address, diet, allergies and budget.

The active person's details are kept on the User row, which is what every rule already reads (guardrails, search,
cart, preview, Genie and the MCP tools), so switching person needs no change in any of them. Accounts that only
ever order for themselves have no rows here at all; the "me" row is written when the first other person is added.

Switching empties the cart, and a preview is bound to the person and address it was made for (orders.cart_hash).
"""

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.db.models import DIETS, Order, OrderPerson, Person, User
from app.services.allergens import canonical_list
from app.services.cart import clear_cart, lock_cart
from app.services.errors import NotFound, TwiggyError
from app.services.geo import city_centre, normalise_city

ME = "me"  # the account holder's id outside this module
MAX_PEOPLE = 10  # besides "me"


def lock(db: Session, user: User) -> None:
    """One change of person or profile at a time per account, working from what is saved now."""
    db.flush()
    db.execute(update(User).where(User.id == user.id).values(city=User.city)
               .execution_options(synchronize_session=False))
    db.refresh(user)


def rows(db: Session, user: User) -> list[Person]:
    return list(db.scalars(select(Person).where(Person.user_id == user.id)
                           .order_by(Person.is_me.desc(), Person.created_at)))


def active(db: Session, user: User) -> Person | None:
    """The person being ordered for, or None when it is the account holder."""
    return db.scalar(select(Person).where(Person.user_id == user.id, Person.is_active, Person.is_me.is_(False)))


def active_id(db: Session, user: User) -> str:
    p = active(db, user)
    return p.id if p else ME


def save_active(db: Session, user: User) -> None:
    """Copy the account's current details to the active person's row, if people are in use."""
    p = db.scalar(select(Person).where(Person.user_id == user.id, Person.is_active))
    if p is not None:
        p.city, p.address, p.diet = user.city, user.address, user.diet
        p.allergens, p.default_budget_inr = list(user.allergens or []), user.default_budget_inr
        db.flush()


def _activate(db: Session, user: User, person: Person) -> None:
    lock_cart(db, user)
    clear_cart(db, user)
    for p in rows(db, user):
        p.is_active = p.id == person.id
    user.city, user.address, user.diet = person.city, person.address, person.diet
    user.lat, user.lng = city_centre(person.city)
    user.allergens, user.default_budget_inr = list(person.allergens or []), person.default_budget_inr
    db.flush()


def _clean_name(name: str) -> str:
    name = " ".join(name.split())[:60]
    if not name:
        raise TwiggyError("INVALID_NAME", "Please tell us their name.", status=422)
    if name.lower() == ME:
        raise TwiggyError("INVALID_NAME", "\"Me\" is your own profile. Please use their name.", status=422)
    return name


def add(db: Session, user: User, *, name: str, city: str, address: str, diet: str, allergens: list[str],
        budget: int) -> Person:
    """Save someone else and start ordering for them."""
    name, address, city = _clean_name(name), address.strip()[:500], normalise_city(city)
    if not address:
        raise TwiggyError("INVALID_ADDRESS", "Please add their delivery address.", status=422)
    if city_centre(city) is None:
        raise TwiggyError("UNKNOWN_CITY", f"Twiggy does not deliver in '{city}' yet", status=422)
    if diet not in DIETS:
        raise TwiggyError("INVALID_DIET", f"Diet must be one of {', '.join(DIETS)}.", status=422)
    if budget <= 0:
        raise TwiggyError("INVALID_BUDGET", "Budget must be greater than 0.", status=422)
    allergens = canonical_list(allergens)
    lock(db, user)
    have = rows(db, user)
    if any(p.name.lower() == name.lower() for p in have):
        raise TwiggyError("NAME_TAKEN", f"You already have a profile for {name}. Switch to it instead.", status=409)
    if len([p for p in have if not p.is_me]) >= MAX_PEOPLE:
        raise TwiggyError("TOO_MANY_PEOPLE", f"You can save up to {MAX_PEOPLE} people. Remove one first.", status=409)
    if not have:
        db.add(Person(user_id=user.id, name="Me", is_me=True, is_active=True, city=user.city, address=user.address,
                      diet=user.diet, allergens=list(user.allergens or []), default_budget_inr=user.default_budget_inr))
    person = Person(user_id=user.id, name=name, is_me=False, is_active=False, city=city, address=address, diet=diet,
                    allergens=allergens, default_budget_inr=budget)
    db.add(person)
    db.flush()
    _activate(db, user, person)
    return person


def _find(db: Session, user: User, person_id: str) -> Person:
    which = Person.is_me if person_id == ME else Person.id == person_id
    p = db.scalar(select(Person).where(Person.user_id == user.id, which))
    if p is None:
        raise NotFound("Person")
    return p


def switch(db: Session, user: User, person_id: str) -> None:
    lock(db, user)
    if person_id == active_id(db, user):
        return  # already ordering for them: keep the cart
    _activate(db, user, _find(db, user, person_id))


def remove(db: Session, user: User, person_id: str) -> None:
    """Forget someone's details. Their past orders stay in the account's order list, under their name."""
    lock(db, user)
    p = _find(db, user, person_id)
    if p.is_me:
        raise TwiggyError("CANNOT_REMOVE", "This is your own profile, so it can't be removed.", status=422)
    if p.is_active:
        _activate(db, user, _find(db, user, ME))
    db.delete(p)
    db.flush()


# ---------------------------------------------------------------- orders

def tag_order(db: Session, user: User, order: Order) -> None:
    """Remember who an order was for. An order without a tag was for the account holder."""
    p = active(db, user)
    if p is not None:
        db.add(OrderPerson(order_id=order.id, person_id=p.id, name=p.name))
        db.flush()


def tags_of(db: Session, order_ids: list[str]) -> dict[str, tuple[str, str]]:
    """{order id: (person id, their name)}; orders for the account holder are left out."""
    found = db.scalars(select(OrderPerson).where(OrderPerson.order_id.in_(order_ids)))
    return {t.order_id: (t.person_id, t.name) for t in found}
