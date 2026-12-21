"""POST /api/chat: one user message in, a Server-Sent Events stream of the Genie turn out."""

import logging

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from app.agent import genie
from app.agent.gemini import LLM, GeminiLLM
from app.api.deps import current_user
from app.db.models import User
from app.services.errors import TwiggyError

router = APIRouter(prefix="/api", tags=["chat"])
log = logging.getLogger("twiggy.chat")


class ChatRequest(BaseModel):
    conversation_id: str | None = Field(None, max_length=64)
    message: str = Field(min_length=1, max_length=2000)


def get_llm() -> LLM:
    """Overridden in tests with a scripted model."""
    return GeminiLLM()


@router.post("/chat")
async def chat(body: ChatRequest, user: User = Depends(current_user), llm: LLM = Depends(get_llm)):
    user_id, message = user.id, body.message.strip()
    if not message:
        raise TwiggyError("EMPTY_MESSAGE", "Type a message first.", status=422)
    if body.conversation_id:
        genie.load(user_id, body.conversation_id)  # 404 now, before the stream starts, if it isn't theirs

    async def stream():
        try:
            async for event, data in genie.run_turn(user_id, body.conversation_id, message, llm):
                yield genie.sse(event, data)
        except Exception:
            log.exception("chat turn failed")
            yield genie.sse("error", {"message": "Something went wrong on our side. Please try again."})
            yield genie.sse("done", {})

    return StreamingResponse(stream(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})
