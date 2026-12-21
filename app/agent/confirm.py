"""Reading the user's own words for consent. Code, not the model, decides whether a message is a "yes",
whether it states the right amount, and whether it asks to cancel.
"""

import re

_YES = re.compile(
    r"\b(yes|yeah|yea|yep|yup|ya|haan|han|ji|sure|ok|okay|okk|confirm|confirmed|go ahead|place it|place the order|"
    r"place order|order it|do it|please do|sounds good|perfect|go for it|book it|done)\b",
    re.I,
)
_NO = re.compile(
    r"\b(no|nope|nah|not|don'?t|do not|wait|hold on|hold|stop|cancel|change|instead|remove|later|nahi|mat)\b", re.I
)
_PREFIXED = re.compile(r"(?:₹|\brs\.?|\binr)\s*(\d[\d,]*\d|\d)", re.I)
_ANY = re.compile(r"(\d[\d,]*\d|\d)")
_CANCEL = re.compile(r"\b(cancel|call off|don'?t want (it|the order)|stop the order)\b", re.I)


def is_affirmative(message: str) -> bool:
    """True for a clear yes ("yes", "Yes, place the order for ₹2,176", "ok go ahead"); false if any
    hesitation or change is mixed in ("yes but remove the raita", "no", "wait")."""
    return bool(_YES.search(message)) and not _NO.search(message)


def parse_amount(message: str) -> int | None:
    """The amount the user stated: a ₹/Rs/INR-prefixed number wins, else the first number. Commas are
    ignored ("₹2,176" -> 2176)."""
    m = _PREFIXED.search(message) or _ANY.search(message)
    return int(m.group(1).replace(",", "")) if m else None


def asks_to_cancel(message: str) -> bool:
    return bool(_CANCEL.search(message))
