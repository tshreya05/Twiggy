"""Voice input: limits, bad recordings and service failures. Sarvam is replaced by a stand-in."""

import json
from datetime import timedelta

import httpx
import pytest
from sqlalchemy import delete, update

from app.config import get_settings
from app.db.models import VoiceClip, utcnow
from app.db.session import session_scope
from app.services import voice
from tests.test_day3 import H, user  # noqa: F401  (user is a fixture)

WEBM = {"Content-Type": "audio/webm;codecs=opus"}


@pytest.fixture
def sarvam(monkeypatch):
    """Turns voice on and answers as Sarvam would. Set .status / .reply; .calls holds the requests."""
    class Stand:
        status, reply, calls = 200, {"transcript": " do plate  masala dosa "}, []

        def handle(self, request):
            self.calls.append(request)
            if self.status is None:
                raise httpx.ConnectError("down")
            return httpx.Response(self.status, json=self.reply)

    s = Stand()
    s.calls = []
    real = httpx.Client
    monkeypatch.setattr(get_settings(), "sarvam_api_key", "test-key")
    monkeypatch.setattr(voice.httpx, "Client", lambda **_: real(transport=httpx.MockTransport(s.handle)))
    with session_scope() as db:
        db.execute(delete(VoiceClip))
    return s


def say(client, token, audio=b"sound", headers=WEBM):
    return client.post("/api/voice/transcribe", headers={**H(token), **headers}, content=audio)


def test_off_without_a_key(client, user):  # noqa: F811
    t = user()
    assert client.get("/api/voice", headers=H(t)).json() == {"enabled": False}
    r = say(client, t)
    assert r.status_code == 503 and r.json()["error"] == "VOICE_UNAVAILABLE"


def test_sign_in_is_required(client, sarvam):
    assert client.get("/api/voice").status_code == 401
    assert client.post("/api/voice/transcribe", headers=WEBM, content=b"x").status_code == 401
    assert not sarvam.calls


def test_transcribes_with_the_menu_foods_as_key_terms(client, user, sarvam):  # noqa: F811
    t = user()
    assert client.get("/api/voice", headers=H(t)).json() == {"enabled": True}
    r = say(client, t)
    assert r.status_code == 200 and r.json() == {"text": "do plate masala dosa"}
    assert "test-key" not in r.text
    sent = sarvam.calls[0]
    assert sent.headers["api-subscription-key"] == "test-key"
    body = sent.content.decode("utf-8", "replace")
    terms = json.loads(next(line for line in body.splitlines() if line.startswith("[")))
    assert "Masala Dosa" in terms and len(terms) <= 50 and not any("(" in x for x in terms)


def test_bad_recordings_never_reach_sarvam(client, user, sarvam):  # noqa: F811
    t = user()
    assert say(client, t, headers={"Content-Type": "text/html"}).status_code == 415
    assert say(client, t, audio=b"").json()["error"] == "NO_SPEECH"
    assert say(client, t, audio=b"x" * (voice.MAX_BYTES + 1)).status_code == 413
    assert not sarvam.calls


def test_silence(client, user, sarvam):  # noqa: F811
    sarvam.reply = {"transcript": ""}
    r = say(client, user())
    assert r.status_code == 422 and r.json()["error"] == "NO_SPEECH"


@pytest.mark.parametrize("status", [None, 402, 403, 429, 500])
def test_service_failures_say_to_type_instead(client, user, sarvam, status):  # noqa: F811
    sarvam.status, sarvam.reply = status, {"error": {"message": "secret detail"}}
    r = say(client, user())
    assert r.status_code == 503 and "type" in r.json()["message"] and "secret" not in r.text


def test_limits(client, user, sarvam, monkeypatch):  # noqa: F811
    a, b = user(), user()
    for _ in range(voice.PER_MINUTE):
        assert say(client, a).status_code == 200
    assert say(client, a).status_code == 429
    assert say(client, b).status_code == 200  # the per-minute limit is per user

    with session_scope() as db:
        db.execute(update(VoiceClip).values(created_at=utcnow() - timedelta(minutes=2)))
    assert say(client, a).status_code == 200
    monkeypatch.setattr(voice, "EVERYONE_PER_DAY", len(sarvam.calls))
    r = say(client, b)  # the shared daily limit protects the credit
    assert r.status_code == 429 and "today" in r.json()["message"]


# ---------------------------------------------------------------- replies read aloud

def conversation(client, token, *contents):
    from app.db.models import Conversation
    from app.services.auth import verify_token
    with session_scope() as db:
        c = Conversation(user_id=verify_token(token), contents=list(contents), state={"turn": 1})
        db.add(c)
        db.flush()
        return c.id


def model(text):
    return {"role": "model", "parts": [{"text": text}]}


def speak(client, token, conv, **extra):
    return client.post("/api/voice/speak", headers=H(token), json={"conversation_id": conv, **extra})


@pytest.fixture
def spoken(sarvam):
    from app.db.models import SpokenReply
    sarvam.reply = {"audios": ["QUJD"]}
    with session_scope() as db:
        db.execute(delete(SpokenReply))
    return sarvam


def test_speaks_the_latest_reply_and_nothing_the_browser_sends(client, user, spoken):  # noqa: F811
    t = user()
    conv = conversation(client, t, model("Old."), {"role": "user", "parts": [{"text": "hi"}]},
                        model("**Idli Sambar** is ₹1,228. Shall I add it?"))
    r = speak(client, t, conv, text="something else entirely")
    assert r.status_code == 200 and r.json() == {"audio": "QUJD"}
    sent = json.loads(spoken.calls[0].content)
    assert sent["text"] == "Idli Sambar is 1228 rupees. Shall I add it?" and sent["language_code"] == "en-IN"


def test_another_users_reply_is_not_readable(client, user, spoken):  # noqa: F811
    conv = conversation(client, user(), model("Private."))
    assert speak(client, user(), conv).status_code == 404
    assert client.post("/api/voice/speak", json={"conversation_id": conv}).status_code == 401
    assert not spoken.calls


def test_hindi_and_long_replies():
    text, lang = voice.for_speech("Idli Sambar ₹228 का है। " * 60)
    assert lang == "hi-IN" and "228 रुपये" in text and len(text) <= voice.MAX_SPOKEN and text.endswith("।")


def test_nothing_to_say_and_failures(client, user, spoken):  # noqa: F811
    t = user()
    assert speak(client, t, conversation(client, t)).status_code == 422
    conv = conversation(client, t, model("Hello."))
    for status, reply in ((None, {}), (402, {"error": "secret"}), (200, {}), (200, {"audios": []})):
        spoken.status, spoken.reply = status, reply
        r = speak(client, t, conv)
        assert r.status_code == 503 and "secret" not in r.text


def test_speech_has_its_own_limit(client, user, spoken, monkeypatch):  # noqa: F811
    t = user()
    conv = conversation(client, t, model("Hello."))
    monkeypatch.setattr(voice, "SPEECH_EVERYONE_PER_DAY", 1)
    assert speak(client, t, conv).status_code == 200
    r = speak(client, t, conv)
    assert r.status_code == 429 and "read" in r.json()["message"] and len(spoken.calls) == 1
