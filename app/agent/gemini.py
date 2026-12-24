"""A small streaming client for the Gemini API (generateContent over SSE) with function calling.

The agent only depends on the LLM protocol below, so tests swap in a scripted fake model.
"""

import json
import re
from collections.abc import AsyncIterator
from typing import Protocol

import anyio
import httpx

from app.config import get_settings

API = "https://generativelanguage.googleapis.com/v1beta/models/{model}:streamGenerateContent"


def is_daily_limit(body: str) -> bool:
    return bool(re.search(r"per[ _]?day", body, re.IGNORECASE))


def _retry_delay(body: str, attempt: int = 0) -> float | None:
    """Seconds to wait before retrying a 429, or None when waiting won't help (a daily limit).

    Uses the wait Gemini asks for ("retryDelay": "23s", or "retry in 23.5s" in the message). Some 429s
    give none; those get 15, 30, then 45 seconds, enough for a per-minute window to pass."""
    if is_daily_limit(body):
        return None
    m = re.search(r'"retryDelay":\s*"(\d+(?:\.\d+)?)s"', body) or re.search(r"retry in (\d+(?:\.\d+)?)s", body)
    return float(m.group(1)) if m else 15.0 * (attempt + 1)


class LLMError(Exception):
    """The model could not answer. `message` is safe to show the user."""

    def __init__(self, message: str, detail: str = "", daily_limit: bool = False):
        super().__init__(detail or message)
        self.daily_limit = daily_limit  # no more answers today: Genie falls back to a plain search
        self.message = message
        self.detail = detail  # for logs and eval results only, never shown to the user


class LLM(Protocol):
    def stream(self, system: str, contents: list[dict], tools: list[dict],
               allow_tools: bool = True) -> AsyncIterator[dict]:
        """Yield the model's response parts as they arrive: {"text": ...} or {"functionCall": {...}}.
        Parts are yielded exactly as received (including any thoughtSignature), because they must be
        sent back unchanged in the next request."""
        ...


class GeminiLLM:
    def __init__(self, api_key: str | None = None, model: str | None = None, thinking_level: str | None = "low"):
        s = get_settings()
        self.api_key = api_key or s.gemini_api_key
        self.model = model or s.gemini_model
        self.last_error = ""  # raw reason for the last failed call
        self.thinking_level = thinking_level
        # Token counts of the most recent call (Gemini's usageMetadata), for evals and cost reporting.
        self.last_usage: dict = {}

    async def stream(self, system: str, contents: list[dict], tools: list[dict],
                     allow_tools: bool = True) -> AsyncIterator[dict]:
        if not self.api_key:
            raise LLMError("Genie isn't configured yet (no GEMINI_API_KEY).")
        body: dict = {
            "systemInstruction": {"parts": [{"text": system}]},
            "contents": contents,
            "tools": [{"functionDeclarations": tools}] if tools else [],
            "generationConfig": {"temperature": 0.3},
        }
        if tools and not allow_tools:  # declared (the history has calls) but not callable: answer in words
            body["toolConfig"] = {"functionCallingConfig": {"mode": "NONE"}}
        if self.thinking_level:
            body["generationConfig"]["thinkingConfig"] = {"thinkingLevel": self.thinking_level}
        url = API.format(model=self.model)
        self.last_usage = {}
        headers = {"x-goog-api-key": self.api_key}

        for attempt in range(4):
            try:
                async with httpx.AsyncClient(timeout=httpx.Timeout(90, connect=15)) as client:
                    async with client.stream("POST", url, params={"alt": "sse"}, headers=headers, json=body) as r:
                        if r.status_code == 429 and attempt < 3:
                            # Per-minute limit: wait as long as Gemini asks (up to a minute), then retry.
                            # A daily limit asks for far longer, so it fails fast below.
                            wait = _retry_delay((await r.aread()).decode("utf-8", "replace"), attempt)
                            if wait is not None and wait <= 60:
                                await anyio.sleep(wait + 1)
                                continue
                        if r.status_code in (500, 502, 503, 504) and attempt < 2:
                            await anyio.sleep(2 * (attempt + 1))
                            continue
                        if r.status_code == 400 and self.thinking_level and b"thinking" in (await r.aread()).lower():
                            # Model without thinking levels: retry without the option.
                            self.thinking_level = None
                            body["generationConfig"].pop("thinkingConfig", None)
                            continue
                        if r.status_code != 200:
                            detail = (await r.aread()).decode("utf-8", "replace")[:1500]
                            self.last_error = f"HTTP {r.status_code}: {detail}"
                            if r.status_code == 429 and is_daily_limit(detail):
                                raise LLMError("Genie has used up its free AI requests for today. Your cart and "
                                               "orders are safe; please try again later.", detail, daily_limit=True)
                            if r.status_code == 429:
                                raise LLMError("Genie is getting a lot of requests right now. Please try again "
                                               "in a minute.", detail)
                            raise LLMError("Genie couldn't reach its language model. Please try again.",
                                           f"HTTP {r.status_code}: {detail}")
                        async for line in r.aiter_lines():
                            if not line.startswith("data: "):
                                continue
                            chunk = json.loads(line[6:])
                            if "usageMetadata" in chunk:  # cumulative; the last chunk holds the totals
                                um = chunk["usageMetadata"]
                                self.last_usage = {
                                    "input_tokens": um.get("promptTokenCount", 0),
                                    "output_tokens": um.get("candidatesTokenCount", 0)
                                    + um.get("thoughtsTokenCount", 0),
                                }
                            for cand in chunk.get("candidates", [])[:1]:
                                for part in cand.get("content", {}).get("parts", []):
                                    if part.get("thought"):
                                        continue  # internal reasoning summary, never shown
                                    if part.get("text") == "" and "thoughtSignature" not in part:
                                        continue
                                    yield part
                        return
            except httpx.HTTPError as e:
                if attempt < 2:
                    await anyio.sleep(2 * (attempt + 1))
                    continue
                raise LLMError("Genie couldn't reach its language model. Please try again.", repr(e)) from e
        raise LLMError("Genie is busy right now. Please try again in a minute.")
