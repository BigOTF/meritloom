"""Offer an editable line, without giving the model authority to invent facts."""

import json
import re
from collections.abc import Callable

from pydantic import BaseModel, Field

from app.agents.matching import ALIASES, NEGATIVE
from app.schemas.profile import Fact
from app.services.gateway import Unavailable


class Choice(BaseModel):
    index: int = Field(ge=-1, le=11)


class Suggestion(BaseModel):
    text: str
    replace_index: int | None = None
    assisted: bool = False


UI_PARTS = re.compile(
    r"\b(buttons?|forms?|navigation menus?|modal dialogs?|dropdowns?|screens?|navigation bars?)\b",
    re.IGNORECASE,
)
ALIASES_MORE = (
    *ALIASES,
    ("ui", "user interface", "user interfaces"),
    ("ux", "user experience"),
    ("api", "application programming interface"),
)


def draft(
    fact: Fact, term: str, choose: Callable[[str], Choice] | None = None
) -> Suggestion:
    options = []
    aliases = next((group for group in ALIASES_MORE if term.lower() in group), ())
    for i, line in enumerate(fact.details.splitlines()):
        if (
            not 8 <= len(line) <= 395
            or NEGATIVE.search(line)
            or re.search(
                r"https?://|@|(?:didn|haven|hasn|wasn|couldn)['’]t|\b(?:avoid|lack|excluded|instead of|unrelated)\b",
                line,
                re.IGNORECASE,
            )
        ):
            continue
        for alias in aliases:
            if alias == term.lower():
                continue
            match = re.search(
                r"(?<![\w+#])" + re.escape(alias) + r"(?![\w+#])", line, re.IGNORECASE
            )
            if match:
                options.append(
                    (i, line[: match.end()] + " (" + term + ")" + line[match.end() :])
                )
                break
        else:
            if (
                term.lower() == "ui"
                and UI_PARTS.search(line)
                and re.search(
                    r"\b(built|designed|implemented|created|developed|redesigned|improved)\b",
                    line,
                    re.IGNORECASE,
                )
            ):
                options.append((i, UI_PARTS.sub(lambda m: "UI " + m[0], line, count=1)))
        if len(options) >= 12:
            break
    if not options:
        return Suggestion(
            text=f"Used {term} to [describe what you did and the result]."
        )
    selected = 0
    assisted = False
    if choose:
        try:
            pick = choose(
                json.dumps(
                    {"term": term, "lines": [line for _, line in options]},
                    ensure_ascii=False,
                )
            )
            if 0 <= pick.index < len(options):
                selected = pick.index
                assisted = True
            elif pick.index == -1:
                return Suggestion(
                    text=f"Used {term} to [describe what you did and the result]."
                )
        except (Unavailable, ValueError):
            pass
    index, text = options[selected]
    return Suggestion(text=text, replace_index=index, assisted=assisted)
