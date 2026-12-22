"""Speech with Sarvam AI: the user's voice to text (saaras), and Genie's reply to voice (bulbul).

Speech to text. The text only fills the message box: the user reads it and presses
Send, so a misheard word can't order anything or get past an allergy.

- The API key stays on the server. Audio is passed on and never stored or logged; neither is the transcript.
- Clips are counted in the database (server memory isn't shared on serverless hosts), per user and for
  everyone together, so nobody can use up the credit.

Text to speech reads only Genie's latest reply in the user's own conversation, looked up here: the browser
can't send text of its own to be spoken.
"""

import json
import logging
import re
from datetime import timedelta

import httpx
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db.models import Conversation, Dish, SpokenReply, User, VoiceClip, utcnow
from app.services.errors import NotFound, TwiggyError

log = logging.getLogger("twiggy.voice")

URL = "https://api.sarvam.ai/speech-to-text"
MODEL = "saaras:v4"
MAX_BYTES = 1_500_000  # 25 seconds is about 100 KB of Opus, or 400 KB of AAC from Safari
AUDIO_TYPES = {"audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "m4a", "audio/wav": "wav", "audio/mpeg": "mp3"}
PER_MINUTE, PER_DAY, EVERYONE_PER_DAY = 8, 60, 200
SPEECH_URL = "https://api.sarvam.ai/text-to-speech"
SPEECH_MODEL, SPEAKER = "bulbul:v4-flash", "simran_enhi_customer"  # a voice made for mixed Hindi and English
MAX_SPOKEN = 500  # characters read aloud; Rs 2 per 1,000 characters
SPEECH_PER_MINUTE, SPEECH_PER_DAY, SPEECH_EVERYONE_PER_DAY = 8, 30, 80
MAX_KEYTERMS = 50  # Sarvam's limit

UNAVAILABLE = "Voice isn't available right now. You can type your message instead."


def enabled() -> bool:
    return bool(get_settings().sarvam_api_key)


def _count(db: Session, user: User, kind: type[VoiceClip] | type[SpokenReply], limits: tuple[int, int, int],
           too_fast: str, used_up: str) -> None:
    now = utcnow()

    def used(since: timedelta, *where) -> int:
        return db.scalar(select(func.count()).select_from(kind).where(kind.created_at > now - since, *where))

    mine = kind.user_id == user.id
    per_minute, per_day, everyone_per_day = limits
    if used(timedelta(minutes=1), mine) >= per_minute:
        raise TwiggyError("VOICE_LIMIT", too_fast, 429)
    if used(timedelta(days=1), mine) >= per_day or used(timedelta(days=1)) >= everyone_per_day:
        raise TwiggyError("VOICE_LIMIT", used_up, 429)
    db.add(kind(user_id=user.id, created_at=now))
    db.commit()  # counted even if the next step fails


def check_limits(db: Session, user: User) -> None:
    """Counts this recording, or refuses it."""
    _count(db, user, VoiceClip, (PER_MINUTE, PER_DAY, EVERYONE_PER_DAY),
           "That's a lot of recordings in a minute. Wait a moment, or type instead.",
           "Voice has reached its limit for today. You can still type.")


def check_speech_limits(db: Session, user: User) -> None:
    """Counts this spoken reply, or refuses it."""
    _count(db, user, SpokenReply, (SPEECH_PER_MINUTE, SPEECH_PER_DAY, SPEECH_EVERYONE_PER_DAY),
           "That's a lot of replies in a minute. Wait a moment before listening again.",
           "Spoken replies have reached their limit for today. You can still read them.")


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


def last_reply(db: Session, user: User, conversation_id: str) -> str:
    """What Genie last said in this user's conversation."""
    conv = db.scalar(select(Conversation).where(Conversation.id == conversation_id, Conversation.user_id == user.id))
    if conv is None:
        raise NotFound("Conversation")
    last = (conv.contents or [{}])[-1]
    return "".join(p.get("text", "") for p in last.get("parts", [])) if last.get("role") == "model" else ""


def for_speech(text: str) -> tuple[str, str]:
    """(text to read, language code): no markdown, amounts in words' order, at most MAX_SPOKEN characters."""
    hindi = bool(re.search("[\u0900-\u097f]", text))
    text = re.sub(r"₹\s*(\d[\d,]*)", lambda m: f"{m[1].replace(',', '')} {'रुपये' if hindi else 'rupees'}", text)
    text = " ".join(re.sub(r"[*_#`>]|^\s*[-•]\s+", " ", text, flags=re.M).split())
    if len(text) > MAX_SPOKEN:  # stop at the end of a sentence
        cut = text[:MAX_SPOKEN]
        end = max(cut.rfind(c) for c in ".?!।")
        text = cut[:end + 1] if end > 0 else cut
    return text, "hi-IN" if hindi else "en-IN"


def speak(text: str, language: str, client: httpx.Client | None = None) -> str:
    """The text as MP3, base64-encoded."""
    body = {"text": text, "language_code": language, "model": SPEECH_MODEL, "speaker": SPEAKER,
            "output_audio_codec": "mp3", "speech_sample_rate": 24000, "enable_preprocessing": True}
    http = client or httpx.Client(timeout=httpx.Timeout(30, connect=10))
    try:
        r = http.post(SPEECH_URL, headers={"api-subscription-key": get_settings().sarvam_api_key}, json=body)
        audio = "".join(r.json()["audios"]) if r.status_code == 200 else ""
    except (httpx.HTTPError, ValueError, KeyError) as e:
        log.warning("Sarvam speech failed: %s", type(e).__name__)
        raise TwiggyError("VOICE_UNAVAILABLE", UNAVAILABLE, 503) from e
    finally:
        if client is None:
            http.close()
    if not audio:
        log.warning("Sarvam speech answered HTTP %s: %s", r.status_code, r.text[:300])
        raise TwiggyError("VOICE_UNAVAILABLE", UNAVAILABLE, 503)
    return audio
