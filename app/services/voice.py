"""Speech to text with Sarvam AI (saaras). The text only fills the message box: the user reads it and presses
Send, so a misheard word can't order anything or get past an allergy.

- The API key stays on the server. Audio is passed on and never stored or logged; neither is the transcript.
- Clips are counted in the database (server memory isn't shared on serverless hosts), per user and for
  everyone together, so nobody can use up the credit.
"""

import json
import logging
import re
from datetime import timedelta

import httpx
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db.models import Dish, User, VoiceClip, utcnow
from app.services.errors import TwiggyError

log = logging.getLogger("twiggy.voice")

URL = "https://api.sarvam.ai/speech-to-text"
MODEL = "saaras:v4"
MAX_BYTES = 1_500_000  # 25 seconds is about 100 KB of Opus, or 400 KB of AAC from Safari
AUDIO_TYPES = {"audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "m4a", "audio/wav": "wav", "audio/mpeg": "mp3"}
PER_MINUTE, PER_DAY, EVERYONE_PER_DAY = 8, 60, 200
MAX_KEYTERMS = 50  # Sarvam's limit

UNAVAILABLE = "Voice isn't available right now. You can type your message instead."


def enabled() -> bool:
    return bool(get_settings().sarvam_api_key)


def check_limits(db: Session, user: User) -> None:
    """Counts this clip, or refuses it."""
    now = utcnow()

    def used(since: timedelta, *where) -> int:
        return db.scalar(select(func.count()).select_from(VoiceClip).where(VoiceClip.created_at > now - since, *where))

    mine = VoiceClip.user_id == user.id
    if used(timedelta(minutes=1), mine) >= PER_MINUTE:
        raise TwiggyError("VOICE_LIMIT", "That's a lot of recordings in a minute. Wait a moment, or type instead.", 429)
    if used(timedelta(days=1), mine) >= PER_DAY or used(timedelta(days=1)) >= EVERYONE_PER_DAY:
        raise TwiggyError("VOICE_LIMIT", "Voice has reached its limit for today. You can still type.", 429)
    db.add(VoiceClip(user_id=user.id, created_at=now))
    db.commit()  # counted even if the next step fails


def keyterms(db: Session) -> list[str]:
    """The foods on the menus, without sizes, so "chole bhature" isn't heard as something else."""
    names = {re.sub(r"\s*\([^)]*\)", "", n).strip() for n in db.scalars(select(Dish.name).distinct())}
    return sorted(names)[:MAX_KEYTERMS]


def transcribe(audio: bytes, content_type: str, terms: list[str], client: httpx.Client | None = None) -> str:
    ext = AUDIO_TYPES[content_type]
    # codemix writes amounts as digits ("under 300"), so they are easy to check before sending.
    data = {"model": MODEL, "mode": "codemix", "language_code": "unknown", "keyterms": json.dumps(terms)}
    http = client or httpx.Client(timeout=httpx.Timeout(30, connect=10))
    try:
        r = http.post(URL, headers={"api-subscription-key": get_settings().sarvam_api_key}, data=data,
                      files={"file": (f"clip.{ext}", audio, content_type)})
    except httpx.HTTPError as e:
        log.warning("Sarvam unreachable: %s", type(e).__name__)
        raise TwiggyError("VOICE_UNAVAILABLE", UNAVAILABLE, 503) from e
    finally:
        if client is None:
            http.close()
    if r.status_code != 200:
        # 402: out of credit, 403: bad key, 429: too many at once. The body holds an error code, no user data.
        log.warning("Sarvam answered HTTP %s: %s", r.status_code, r.text[:300])
        if r.status_code == 400:
            raise TwiggyError("NO_SPEECH", "That recording couldn't be read. Please try again.", 422)
        raise TwiggyError("VOICE_UNAVAILABLE", UNAVAILABLE, 503)
    text = " ".join(str(r.json().get("transcript") or "").split())
    if not text:
        raise TwiggyError("NO_SPEECH", "I didn't catch that. Please try again, a little closer to the microphone.", 422)
    return text[:1000]
