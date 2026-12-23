"""Orders for the web app: preview, place, list, detail, cancel, and a live status stream (Server-Sent Events).

The cart panel's checkout uses the same preview_order / place_order as the MCP tools and Genie, so the
confirmation gate always sits between a cart and an order.
"""

import json
import time

import anyio
from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import current_user
from app.db.models import Confirmation, Order, User
from app.db.session import get_db, session_scope
from app.schemas.tools import CancelOrderOutput, OrderView, PlaceOrderOutput, PreviewOrderOutput
from app.services import orders as order_service
from app.services import people


class WebOrder(OrderView):
    """An order for the web app: also where it went and who it was for. The MCP tools' output stays as it is."""

    delivery_address: str | None = None
    person_id: str = people.ME
    ordered_for: str | None = None  # null for the account holder


class WebPlaced(PlaceOrderOutput):
    order: WebOrder


class WebCancelled(CancelOrderOutput):
    order: WebOrder


class WebPreview(PreviewOrderOutput):
    ordering_for: str | None = None


def web_orders(db: Session, views: list[OrderView]) -> list[WebOrder]:
    tags = people.tags_of(db, [v.order_id for v in views])
    out = []
    for v in views:
        person_id, name = tags.get(v.order_id, (people.ME, None))
        out.append(WebOrder(**v.model_dump(), delivery_address=db.get(Order, v.order_id).delivery_address,
                            person_id=person_id, ordered_for=name))
    return out


def web_order(db: Session, view: OrderView) -> WebOrder:
    return web_orders(db, [view])[0]


router = APIRouter(prefix="/api/orders", tags=["orders"])

POLL_SECONDS = 1.0
KEEPALIVE_SECONDS = 15.0
MAX_STREAM_SECONDS = 4 * 60  # under Vercel's 5-minute limit; the web app reconnects if an order takes longer


class PlaceOrderRequest(BaseModel):
    confirmation_id: str
    confirmed_total_inr: int | None = Field(
        None, description="The amount the user ticked. Needed above ₹2,000 or over budget; must be the exact total.")


@router.post("/preview", response_model=WebPreview)
def preview(user: User = Depends(current_user), db: Session = Depends(get_db)) -> WebPreview:
    p = people.active(db, user)
    return WebPreview(**order_service.preview_order(db, user).model_dump(), ordering_for=p.name if p else None)


@router.post("", response_model=WebPlaced)
def place(body: PlaceOrderRequest, user: User = Depends(current_user),
          db: Session = Depends(get_db)) -> WebPlaced:
    total = db.scalar(select(Confirmation.total_inr).where(Confirmation.id == body.confirmation_id,
                                                           Confirmation.user_id == user.id))
    amount_confirmed = total is not None and body.confirmed_total_inr == total
    out = order_service.place_order(db, user, body.confirmation_id, amount_confirmed)
    return WebPlaced(message=out.message, order=web_order(db, out.order))


@router.get("", response_model=list[WebOrder])
def list_orders(user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[WebOrder]:
    return web_orders(db, order_service.list_orders(db, user))


@router.get("/{order_id}", response_model=WebOrder)
def get_order(order_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)) -> WebOrder:
    return web_order(db, order_service.order_view(db, order_service.get_order(db, user, order_id)))


@router.post("/{order_id}/cancel", response_model=WebCancelled)
def cancel(order_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)) -> WebCancelled:
    out = order_service.cancel_order(db, user, order_id)
    return WebCancelled(message=out.message, order=web_order(db, out.order))


def _snapshot(user_id: str, order_id: str) -> WebOrder:
    with session_scope() as db:
        user = db.get(User, user_id)
        return web_order(db, order_service.order_view(db, order_service.get_order(db, user, order_id)))


@router.get("/{order_id}/events")
async def events(order_id: str, request: Request, user: User = Depends(current_user)):
    """One `data: <OrderView JSON>` message now, then one per status change, until DELIVERED or CANCELLED."""
    user_id = user.id
    first = await anyio.to_thread.run_sync(_snapshot, user_id, order_id)  # 404 before the stream starts

    async def stream():
        last, view = None, first
        started = last_sent = time.monotonic()
        while True:
            if view.status != last:
                last, last_sent = view.status, time.monotonic()
                yield f"event: order\ndata: {json.dumps(view.model_dump(mode='json'))}\n\n"
                if view.status in ("DELIVERED", "CANCELLED"):
                    return
            elif time.monotonic() - last_sent > KEEPALIVE_SECONDS:
                last_sent = time.monotonic()
                yield ": keep-alive\n\n"
            if await request.is_disconnected() or time.monotonic() - started > MAX_STREAM_SECONDS:
                return
            await anyio.sleep(POLL_SECONDS)
            view = await anyio.to_thread.run_sync(_snapshot, user_id, order_id)

    return StreamingResponse(stream(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})
