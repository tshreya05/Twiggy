"""Voice input for the message box: a short recording in, text out (see app/services/voice.py)."""

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.api.deps import current_user
from app.db.models import User
from app.db.session import get_db
from app.services import voice
from app.services.errors import TwiggyError

router = APIRouter(prefix="/api/voice", tags=["voice"])


class VoiceStatus(BaseModel):
    enabled: bool


class Transcript(BaseModel):
    text: str


@router.get("", response_model=VoiceStatus)
def status(_: User = Depends(current_user)) -> VoiceStatus:
    """False without a SARVAM_API_KEY; the web app then shows no microphone."""
    return VoiceStatus(enabled=voice.enabled())


@router.post("/transcribe", response_model=Transcript)
async def transcribe(request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)) -> Transcript:
    """The body is the recording itself, with its audio type as Content-Type."""
    if not voice.enabled():
        raise TwiggyError("VOICE_UNAVAILABLE", voice.UNAVAILABLE, 503)
    content_type = request.headers.get("content-type", "").split(";")[0].strip().lower()
    if content_type not in voice.AUDIO_TYPES:
        raise TwiggyError("BAD_AUDIO", "This recording format isn't supported.", 415)
    audio = bytearray()
    async for chunk in request.stream():  # stop reading at the limit, whatever Content-Length says
        audio += chunk
        if len(audio) > voice.MAX_BYTES:
            raise TwiggyError("AUDIO_TOO_LONG", "That recording is too long. Keep it under 25 seconds.", 413)
    if not audio:
        raise TwiggyError("NO_SPEECH", "The recording was empty. Please try again.", 422)

    def work() -> str:
        voice.check_limits(db, user)
        return voice.transcribe(bytes(audio), content_type, voice.keyterms(db))

    return Transcript(text=await run_in_threadpool(work))
