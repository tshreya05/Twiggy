"""Tokens and users.

Bearer tokens are HS256 JWTs: sub = user id, aud = "twiggy". The same token works for the
REST API and for the MCP server at /mcp.
"""

import hashlib
import hmac
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db.models import DIETS, LoginAttempt, User, utcnow
from app.services.allergens import canonical_list
from app.services.errors import TwiggyError
from app.services.geo import city_centre, normalise_city

AUDIENCE = "twiggy"
ISSUER = "twiggy-commerce"


def issue_token(user_id: str) -> str:
    s = get_settings()
    now = datetime.now(timezone.utc)
    payload = {"sub": user_id, "aud": AUDIENCE, "iss": ISSUER, "iat": now,
               "exp": now + timedelta(hours=s.jwt_ttl_hours)}
    return jwt.encode(payload, s.jwt_secret, algorithm="HS256")


def verify_token(token: str) -> str | None:
    """Return the user id for a valid token, else None."""
    try:
        claims = jwt.decode(token, get_settings().jwt_secret, algorithms=["HS256"],
                            audience=AUDIENCE, issuer=ISSUER)
    except jwt.PyJWTError:
        return None
    sub = claims.get("sub")
    return sub if isinstance(sub, str) else None


def create_user(db: Session, *, diet: str, allergens: list[str], city: str, budget: int,
                email: str | None = None, password_hash: str | None = None, name: str | None = None,
                address: str | None = None, is_eval_user: bool = False) -> User:
    city = normalise_city(city)
    centre = city_centre(city)
    if centre is None:
        raise TwiggyError("UNKNOWN_CITY", f"Twiggy does not deliver in '{city}' yet", status=422)
    user = User(email=email, password_hash=password_hash, name=name, address=address or f"{city} (city centre)",
                city=city, lat=centre[0], lng=centre[1], diet=diet, allergens=canonical_list(allergens),
                default_budget_inr=budget, is_eval_user=is_eval_user)
    db.add(user)
    db.flush()
    return user


# ---------------------------------------------------------------- accounts (web sign-up / login)

MIN_PASSWORD = 8
MAX_WRONG_PASSWORDS, LOGIN_WINDOW = 10, timedelta(minutes=15)  # per email
DEFAULT_PROFILE = dict(diet="veg", allergens=[], city="Bengaluru", budget=500)  # edited in onboarding


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("ascii")


def check_password(password: str, password_hash: str | None) -> bool:
    if not password_hash:
        return False
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("ascii"))
    except ValueError:
        return False


# Checked when the email is unknown, so a wrong email takes as long as a wrong password.
_DUMMY_HASH = bcrypt.hashpw(b"not-a-real-password", bcrypt.gensalt()).decode("ascii")


def _validate_password(password: str) -> None:
    if len(password) < MIN_PASSWORD:
        raise TwiggyError("WEAK_PASSWORD", f"Passwords need at least {MIN_PASSWORD} characters.", status=422)
    if len(password.encode("utf-8")) > 72:  # bcrypt's limit
        raise TwiggyError("WEAK_PASSWORD", "Passwords can be at most 72 bytes long.", status=422)


def _normalise_email(email: str) -> str:
    e = email.strip().lower()
    if "@" not in e or e.startswith("@") or e.endswith("@") or len(e) > 254:
        raise TwiggyError("INVALID_EMAIL", "Please enter a valid email address.", status=422)
    return e


def signup(db: Session, *, email: str, password: str, name: str) -> User:
    email = _normalise_email(email)
    name = name.strip()
    if not name:
        raise TwiggyError("INVALID_NAME", "Please tell us your name.", status=422)
    _validate_password(password)
    if db.scalar(select(User.id).where(func.lower(User.email) == email)) is not None:
        raise TwiggyError("EMAIL_TAKEN", "An account with this email already exists. Sign in instead.", status=409)
    return create_user(db, email=email, password_hash=hash_password(password), name=name[:120],
                       **DEFAULT_PROFILE)


def _count_attempt(db: Session, email: str) -> str:
    """Counts this login as failed until it succeeds, or refuses it. Returns the key its attempts are stored under.

    It is counted before the password is checked, so many guesses sent at once can't slip past the limit. Emails without
    an account count too, so the limit doesn't reveal which ones have one. A refused try isn't counted: the wait doesn't grow.
    """
    key = hmac.new(get_settings().jwt_secret.encode(), email.encode(), hashlib.sha256).hexdigest()
    now = utcnow()
    db.execute(delete(LoginAttempt).where(LoginAttempt.created_at <= now - LOGIN_WINDOW))
    attempt = LoginAttempt(key=key, created_at=now)
    db.add(attempt)
    db.commit()  # kept even though a wrong password raises
    if db.scalar(select(func.count()).select_from(LoginAttempt).where(LoginAttempt.key == key)) > MAX_WRONG_PASSWORDS:
        db.delete(attempt)
        db.commit()
        raise TwiggyError("TOO_MANY_ATTEMPTS", "Too many wrong passwords. Please try again in 15 minutes.", status=429)
    return key


def login(db: Session, *, email: str, password: str) -> User:
    key = _count_attempt(db, email.strip().lower())
    user = db.scalar(select(User).where(func.lower(User.email) == email.strip().lower()))
    # Same message, and a bcrypt check either way, whether the email or the password is wrong.
    ok = check_password(password, user.password_hash if user else _DUMMY_HASH)
    if user is None or not ok:
        raise TwiggyError("INVALID_CREDENTIALS", "That email and password don't match.", status=401)
    db.execute(delete(LoginAttempt).where(LoginAttempt.key == key))
    return user


def update_profile(db: Session, user: User, *, name: str | None, city: str, address: str | None, diet: str,
                   allergens: list[str], budget: int, person_id: str | None = None) -> User:
    """Change the details of the person being ordered for. `person_id` is who the caller thinks that is."""
    from app.services import people
    if diet not in DIETS:
        raise TwiggyError("INVALID_DIET", f"Diet must be one of {', '.join(DIETS)}.", status=422)
    if budget <= 0:
        raise TwiggyError("INVALID_BUDGET", "Budget must be greater than 0.", status=422)
    city = normalise_city(city)
    centre = city_centre(city)
    if centre is None:
        raise TwiggyError("UNKNOWN_CITY", f"Twiggy does not deliver in '{city}' yet", status=422)
    people.lock(db, user)
    if person_id is not None and person_id != people.active_id(db, user):
        # Another tab switched person: saving would put one person's allergies on another.
        raise TwiggyError("PROFILE_SWITCHED", "You're now ordering for someone else, so nothing was saved. "
                                              "Reload the page and try again.", status=409)
    if city != user.city:
        # A cart from another city can't be delivered here.
        from app.services.cart import clear_cart
        clear_cart(db, user)
        user.lat, user.lng = centre
    user.city = city
    user.name = (name or "").strip()[:120] or None
    user.address = (address or "").strip()[:500] or f"{city} (city centre)"
    user.diet = diet
    user.allergens = canonical_list(allergens)
    user.default_budget_inr = budget
    db.flush()
    people.save_active(db, user)
    return user
