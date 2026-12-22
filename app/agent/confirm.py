"""Reading the user's own words for consent. Code, not the model, decides whether a message is a "yes",
whether it states the right amount, and whether it asks to add something or to cancel.

Voice input writes Hindi in Devanagari, so each check knows those words too.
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

def _hindi(*words: str) -> re.Pattern:
    """Whole Devanagari words. \\b can't be used: it splits a word at its vowel signs."""
    return re.compile("(?<![\u0900-\u0963])(" + "|".join(words) + ")(?![\u0900-\u0963])")


_YES_HI = _hindi("हाँ", "हां", "हा", "जी", "ठीक है", "ओके", "यस", "कर दो", "कर दीजिए", "कर दीजिये", "पक्का", "कन्फर्म")
_NO_HI = _hindi("नहीं", "नही", "ना", "मत", "रुको", "रुकिए", "रुक", "बाद में", "बदल", "बदलो", "हटा", "हटाओ", "कैंसल",
                "कैंसिल", "रद्द", "नो", "लेकिन", "दूसरा", "दूसरी")
_CANCEL_HI = _hindi("कैंसल", "कैंसिल", "रद्द")
# Asking for something to be put in the cart. "I want", "get me" and a bare dish name are requests for
# suggestions: Genie proposes a dish and asks first.
_ADD = re.compile(r"\b(order|reorder|add|buy|book|put .*cart|mangwa\w*|manga do|mangao|daal do|dal do)\b", re.I)
_ADD_HI = _hindi("ऑर्डर", "आर्डर", "ऐड", "एड", "जोड़ो", "जोड़ दो", "डाल दो", "डालो", "मंगा दो", "मँगा दो", "मंगाओ",
                 "मंगवा दो", "मंगवाओ", "कार्ट")
_EDIT = re.compile(r"\b(swap|replace|change|instead|make it|switch|badal\w*)\b", re.I)
_EDIT_HI = _hindi("बदल", "बदलो", "बदल दो", "की जगह", "के बदले")
_LOOK = re.compile(r"\b(show|options?|menu|list|what|which|how|dikha\w*|batao|kya|don'?t|do not|not)\b|\?", re.I)
_LOOK_HI = _hindi("दिखाओ", "दिखा दो", "दिखाइए", "दिखा", "ऑप्शन", "ऑप्शंस", "विकल्प", "मेन्यू", "मेनू", "बताओ", "बताइए", "क्या", "कौन सा",
                  "नहीं", "नही", "मत")
_PREFIXED = re.compile(r"(?:₹|\brs\.?|\binr)\s*(\d[\d,]*\d|\d)", re.I)
_ANY = re.compile(r"(\d[\d,]*\d|\d)")
_CANCEL = re.compile(r"\b(cancel|call off|don'?t want (it|the order)|stop the order)\b", re.I)


def is_affirmative(message: str) -> bool:
    """True for a clear yes ("yes", "Yes, place the order for ₹2,176", "ok go ahead"); false if any
    hesitation or change is mixed in ("yes but remove the raita", "no", "wait")."""
    yes = _YES.search(message) or _YES_HI.search(message)
    return bool(yes) and not (_NO.search(message) or _NO_HI.search(message))


def parse_amount(message: str) -> int | None:
    """The amount the user stated: a ₹/Rs/INR-prefixed number wins, else the first number. Commas are
    ignored ("₹2,176" -> 2176)."""
    m = _PREFIXED.search(message) or _ANY.search(message)
    return int(m.group(1).replace(",", "")) if m else None


def asks_to_cancel(message: str) -> bool:
    return bool(_CANCEL.search(message) or _CANCEL_HI.search(message))


def asks_to_add(message: str) -> bool:
    """The user plainly asked to order or add something ("order something spicy", "add a raita")."""
    if re.search(r"\b(don'?t|do not|never) (order|add|buy|book|place)\b", message, re.I):
        return False
    return bool(_ADD.search(message) or _ADD_HI.search(message))


def asks_to_edit(message: str) -> bool:
    """A change to what is already in the cart ("make it two", "swap the paneer")."""
    return bool(_EDIT.search(message) or _EDIT_HI.search(message))


def only_looking(message: str) -> bool:
    """A question, a no, or a request to see options: never a choice of dish."""
    return bool(_LOOK.search(message) or _LOOK_HI.search(message))
