"""Tokens and users.

Bearer tokens are HS256 JWTs: sub = user id, aud = "twiggy". The same token works for the
REST API and for the MCP server at /mcp.
"""

from datetime import datetime, timedelta, timezone

import jwt
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db.models import User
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
