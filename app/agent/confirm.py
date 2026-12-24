"""Reading the user's own words for consent. Code, not the model, decides whether a message is a "yes",
whether it states the right amount, and whether it asks to add something or to cancel.

Voice input writes Hindi in Devanagari, so each check knows those words too.
"""

import re

_YES = re.compile(
    r"\b(yes|yeah|yea|yep|yup|ya|haan|han|ji|sure|ok|okay|okk|confirm|confirmed|go ahead|place it|place the order|"
    r"place order|order it|do it|please do|sounds good|perfect|go for it|book it|done|th?eek h(?:ai|e)|thik h(?:ai|e))\b",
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
# A question, or a request for something more: not consent to the order as previewed.
_UNSURE = re.compile(
    r"\?|\b(what|what's|how|why|when|where|which|who|tell me|show|is (it|this|that|there)|does it|will it|"
    r"add|also|too|extra|another|more|plus|aur|bhi|kya|kitn[aei]|kab|kaise|kaun|batao|dikhao)\b", re.I)
_UNSURE_HI = _hindi("क्या", "कितना", "कितनी", "कितने", "कब", "कैसे", "कौन", "बताओ", "बताइए", "दिखाओ", "और", "भी")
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
    hesitation, change, question or extra is mixed in ("yes but remove the raita", "ok how long will it take?",
    "yes add a coke too"). When in doubt it says no: Genie then asks again, which costs one more message."""
    yes = _YES.search(message) or _YES_HI.search(message)
    unclear = (_NO, _NO_HI, _UNSURE, _UNSURE_HI)
    return bool(yes) and not any(p.search(message) for p in unclear)


# What may stand around a yes without changing it.
_POLITE = re.compile(r"\b(please|pls|thanks|thank you|genie|great|good|fine|it|that|the|order|place|now|for|go|ahead|"
                     r"looks|is|that's|kar ?do|kar d(?:ijiye|ena)|karo|de do|bhai|yaar)\b", re.I)
_PLACE = re.compile(r"\bplace (it|the order|order|my order)\b", re.I)
_ASKS = re.compile(r"\b(tell me|is (it|this|that|there)|does|will|can|could|why|when|where|who|kitn[aei]|kab|kais[aei]|kaun|ky[ou]n?|kahan?)\b", re.I)
_HINGLISH = re.compile(
    r"\b(haan|han|ji|nahi|nahin|mat|aur|bhi|kya|hai|hain|kar|karo|kardo|chahiye|mujhe|mera|meri|mere|ek|wala|wali|wale|dikha\w*|"
    r"batao|mang(a|ao|wa\w*)|dedo|dena|lena|khana|accha|acha|theek|thik|bhai|yaar|jaldi|kuch|bhej\w*|pehla|pehli|"
    r"dusra|doosra|dusri|doosri|thoda|zyada|kitn[aei]|kab|kaise|kaun|badal\w*|hata\w*|daal do|dal do)\b", re.I)


def is_only_yes(message: str) -> bool:
    """A yes and nothing else ("yes", "ok go ahead", "Yes, place the order for ₹2,176"): no model is needed to read it."""
    rest = _POLITE.sub(" ", _YES.sub(" ", _PREFIXED.sub(" ", message)))
    return is_affirmative(message) and not re.search(r"\w", rest)


def says_place(message: str) -> bool:
    return bool(_PLACE.search(message))


def asks_something(message: str) -> bool:
    """The message holds a question, so it needs a real answer."""
    return only_looking(message) or bool(_ASKS.search(message))


def reply_language(message: str, earlier: list[str]) -> str | None:
    """The language of the app's own fixed replies: "en", "hinglish", or None when the model should write the reply
    (another script, or an English request in a Hinglish chat). A bare yes keeps the chat's language."""
    chat = [message, *earlier]
    if any(c.isalpha() and ord(c) > 0x24F for m in chat for c in m):
        return None
    if not any(_HINGLISH.search(m) for m in chat):
        return "en"
    return "hinglish" if _HINGLISH.search(message) or is_only_yes(message) else None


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


_FIRST = re.compile(r"\b(first|1st|pehl[aei]|earlier|previous)\b", re.I)
_MENTIONED = re.compile(r"\b(you|mentioned|said|suggested|earlier|previous|before|bataya|bola|bole)\b", re.I)


def means_an_earlier_one(message: str) -> bool:
    """"The first one you mentioned", "the earlier one": after several suggestions this could be more than one dish."""
    return bool(_FIRST.search(message) and _MENTIONED.search(message))


def only_looking(message: str) -> bool:
    """A question, a no, or a request to see options: never a choice of dish."""
    return bool(_LOOK.search(message) or _LOOK_HI.search(message))
