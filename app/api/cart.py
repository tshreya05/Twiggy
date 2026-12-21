"""GET /api/cart and POST /api/cart/items: the same service the MCP tools use."""

from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import current_user
from app.db.models import User
from app.db.session import get_db
from app.schemas.tools import AddToCartOutput, CartView
from app.services import cart as cart_service

router = APIRouter(prefix="/api/cart", tags=["cart"])


class CartItemRequest(BaseModel):
    dish_id: str
    quantity: int = Field(ge=0, le=cart_service.MAX_QUANTITY)
    mode: Literal["increment", "set"] = "increment"
    clear_cart_first: bool = False


@router.get("", response_model=CartView)
def get_cart(user: User = Depends(current_user), db: Session = Depends(get_db)) -> CartView:
    return cart_service.cart_view(db, user)


@router.post("/items", response_model=AddToCartOutput)
def update_item(body: CartItemRequest, user: User = Depends(current_user),
                db: Session = Depends(get_db)) -> AddToCartOutput:
    return cart_service.add_to_cart(db, user, body.dish_id, body.quantity, body.mode, body.clear_cart_first)
