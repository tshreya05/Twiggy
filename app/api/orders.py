"""Orders for the web app: list, detail, cancel, and a live status stream (Server-Sent Events).

Preview and place go through the agent (MCP tools and, from Day 5, /api/chat), so the confirmation
gate always sits between a cart and an order.
"""

import json
import time

import anyio
from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.api.deps import current_user
from app.db.models import User
from app.db.session import get_db, session_scope
from app.schemas.tools import CancelOrderOutput, OrderView
from app.services import orders as order_service

router = APIRouter(prefix="/api/orders", tags=["orders"])

POLL_SECONDS = 1.0
KEEPALIVE_SECONDS = 15.0
MAX_STREAM_SECONDS = 4 * 60  # under Vercel's 5-minute limit; the web app reconnects if an order takes longer


@router.get("", response_model=list[OrderView])
def list_orders(user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[OrderView]:
    return order_service.list_orders(db, user)


@router.get("/{order_id}", response_model=OrderView)
def get_order(order_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)) -> OrderView:
    return order_service.order_view(db, order_service.get_order(db, user, order_id))


@router.post("/{order_id}/cancel", response_model=CancelOrderOutput)
def cancel(order_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)) -> CancelOrderOutput:
    return order_service.cancel_order(db, user, order_id)


def _snapshot(user_id: str, order_id: str) -> OrderView:
    with session_scope() as db:
        user = db.get(User, user_id)
        return order_service.order_view(db, order_service.get_order(db, user, order_id))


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
