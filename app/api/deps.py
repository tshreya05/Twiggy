"""Shared REST dependencies."""

from fastapi import Depends, Request
from sqlalchemy.orm import Session

from app.db.models import User
from app.db.session import get_db
from app.services.auth import verify_token
from app.services.errors import TwiggyError


def current_user(request: Request, db: Session = Depends(get_db)) -> User:
    """The user from `Authorization: Bearer <token>` (the same token works for /mcp)."""
    header = request.headers.get("authorization", "")
    scheme, _, token = header.partition(" ")
    user_id = verify_token(token.strip()) if scheme.lower() == "bearer" and token.strip() else None
    user = db.get(User, user_id) if user_id else None
    if user is None:
        raise TwiggyError("UNAUTHENTICATED", "Please sign in again.", status=401)
    return user
