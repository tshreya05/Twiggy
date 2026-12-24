"""Search and menus for the web app's Browse page: the same service functions as the MCP tools, no chat model.

With `include_unsafe` nothing in the dataset is left out: dishes that break the user's diet or allergens are listed with the
reason (safe_for_user=false) and still can't be added to a cart.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import current_user
from app.db.models import User
from app.db.session import get_db
from app.schemas.tools import GetMenuOutput, SearchRestaurantsOutput
from app.services import catalog

router = APIRouter(prefix="/api/restaurants", tags=["restaurants"])

MaxPrice = Annotated[int | None, Query(ge=0)]
MinSpice = Annotated[int | None, Query(ge=0, le=5)]


@router.get("", response_model=SearchRestaurantsOutput)
def search(query: Annotated[str | None, Query(max_length=100)] = None,
           cuisine: Annotated[str | None, Query(max_length=60)] = None,
           max_price: MaxPrice = None, min_spice: MinSpice = None,
           min_rating: Annotated[float | None, Query(ge=0, le=5)] = None,
           max_eta_min: Annotated[int | None, Query(ge=1)] = None,
           limit: Annotated[int, Query(ge=1, le=50)] = 50, include_unsafe: bool = False,
           user: User = Depends(current_user), db: Session = Depends(get_db)) -> SearchRestaurantsOutput:
    """Always the user's own city, because orders can only go there."""
    return catalog.search_restaurants(db, user, query=query, cuisine=cuisine, max_price=max_price,
                                      min_spice=min_spice, min_rating=min_rating, max_eta_min=max_eta_min,
                                      limit=limit, include_unsuitable=include_unsafe)


@router.get("/{restaurant_id}/menu", response_model=GetMenuOutput)
def menu(restaurant_id: str, dish_query: Annotated[str | None, Query(max_length=100)] = None,
         max_price: MaxPrice = None, min_spice: MinSpice = None, include_unsafe: bool = False,
         user: User = Depends(current_user), db: Session = Depends(get_db)) -> GetMenuOutput:
    return catalog.get_menu(db, user, restaurant_id, dish_query=dish_query, max_price=max_price, min_spice=min_spice,
                            include_unsafe=include_unsafe)
