"""Recognising a food request the user already made in this chat ("chaat" ... "ok, back to chaat"), so the earlier answer
can be given again without asking the model. When in doubt it is a new request: that only costs a model call."""

import re

# Words that don't change what is being asked for.
_FILLER = set("""i im am id me us we want wanna would like to have get give show find see look looking search need craving feel feeling
please pls some a an the again back go going lets let s ll actually ok okay hmm well so maybe now then just hey hi genie can could you
any food think try""".split())
# Words that point at something said before: the same sentence can mean something else the next time.
_POINTS_BACK = re.compile(
    r"\b(cheaper|cheapest|spicier|milder|lighter|healthier|faster|closer|better|another|others?|else|different|new|instead|those|these|it|"
    r"them|there|same|more|less|rest|first|second|third|last|one|ones|previous|earlier|before|both|either|neither|yes|no thanks|"
    r"aur|dusr[aie]|doosr[aie]|wahi|yeh?|woh?|sasta|saste|sasti)\b", re.I)


def key(message: str, limit: int | None) -> str | None:
    """The request without its filler, in order ("no peanuts" still counts), plus the spending limit that applies.
    None when the message leans on what was said before."""
    if _POINTS_BACK.search(message):
        return None
    words = [w for w in re.findall(r"[^\W_]+", message.lower().replace("'", "")) if w not in _FILLER]
    words = [w[:-1] if len(w) > 3 and w.endswith("s") else w for w in words]
    return f"{' '.join(words)}|{limit or ''}" if words else None
