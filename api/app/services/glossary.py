from urllib.parse import urlsplit

import httpx
from pydantic import BaseModel, ConfigDict, Field, SecretStr

from app.agents.alignment import PATTERNS

DEFINITIONS = {
    "ui": "UI means user interface. It’s what people see and interact with, like buttons, menus and forms. Have you built a screen or improved a form?",
    "ux": "UX means user experience. It’s how easy and pleasant a task feels. Think of a time you simplified a checkout or sign-up flow.",
    "sql": "SQL is a language for working with databases. Have you used queries to find records, combine tables or build reports?",
    "responsive": "Responsive layouts adapt to different screen sizes. Have you made a page work well on both phones and desktops?",
    "accessibility": "Accessibility means making a product usable by people with disabilities. Keyboard navigation and screen reader labels are two examples.",
    "api": "An API lets software systems exchange information. Have you connected an app to a service or built an endpoint?",
    "react": "React is a library for building user interfaces from reusable components. Think of a page or interactive feature you built.",
    "typescript": "TypeScript adds type checking to JavaScript. Have you used it to define data structures or catch errors before deployment?",
    "figma": "Figma is a collaborative design tool. Have you created mockups or translated a design into working screens?",
    "frontend architecture": "Frontend architecture describes how screens, components, state and data access are organized in an application.",
}


class Term(BaseModel):
    model_config = ConfigDict(extra="forbid")
    term: str = Field(min_length=1, max_length=64)


class Explanation(BaseModel):
    meaning: str
    source: str | None = None


def lookup(term: str, key: SecretStr | None) -> Explanation:
    word = term.strip().lower()
    fallback = Explanation(
        meaning=DEFINITIONS.get(
            word,
            "Look at how this term is used in the job posting. If you’re unsure it describes your work, skip this question.",
        )
    )
    if (
        not key
        or not key.get_secret_value()
        or not any(rx.fullmatch(word) for rx in PATTERNS.values())
    ):
        return fallback
    topic = {
        "ui": "UI (user interface)",
        "ux": "UX (user experience)",
        "go": "Go programming language",
    }.get(word, word)
    try:
        response = httpx.post(
            "https://api.tavily.com/search",
            headers={"Authorization": "Bearer " + key.get_secret_value()},
            json={
                "query": f"What does {topic} mean as a job skill? Plain English definition and one work example.",
                "search_depth": "basic",
                "include_answer": True,
                "max_results": 3,
            },
            timeout=5.0,
        )
        response.raise_for_status()
        data = response.json()
        answer = data.get("answer")
        if not isinstance(answer, str) or not answer.strip():
            return fallback
        for result in data.get("results", []):
            url = result.get("url")
            if (
                not isinstance(url, str)
                or not url.startswith("https://")
                or len(url) > 1024
            ):
                continue
            parsed = urlsplit(url)
            if parsed.hostname and not parsed.username and "\\" not in url:
                return Explanation(meaning=answer.strip()[:650], source=url)
    except (httpx.HTTPError, ValueError, AttributeError, TypeError):
        pass
    return fallback
