import re
from uuid import UUID, uuid5

from fastapi import HTTPException

from app.schemas.document import Body
from app.schemas.profile import Fact

CATEGORIES = {
    "Frontend": (
        "frontend|front end|client side|web development",
        "ui|react|react.js|next.js|vue|angular|responsive|frontend architecture|tailwind|tailwind css|html|css",
    ),
    "Languages": (
        "languages|programming languages",
        "javascript|typescript|python|java|go|c++|c#|rust|php|ruby|kotlin|swift|js|ts",
    ),
    "Backend and APIs": (
        "backend|back end|apis|backend and apis|backend apis|server side",
        "graphql|api|apis|node.js|fastapi|django|express|rest|spring",
    ),
    "Databases": (
        "databases|data stores|database|databases and storage",
        "sql|postgresql|mongodb|redis|mysql|sqlite|supabase",
    ),
    "Quality": (
        "quality|qa|testing|testing and quality|quality assurance",
        "testing|accessibility|performance|jest|playwright|cypress|vitest|pytest",
    ),
    "AI and LLM": (
        "ai|ai and llm|ai and llms|machine learning|ai ml",
        "ai|ml|llm|llms|rag|langchain|langgraph",
    ),
    "Cloud and DevOps": (
        "cloud|devops|cloud and devops|infrastructure",
        "aws|docker|kubernetes|azure|linux|terraform|ci/cd",
    ),
    "Design": (
        "design|ui ux|product design",
        "figma|ux|design systems|design system|product design|usability",
    ),
    "Data and analytics": (
        "analytics|data and analytics|data analysis",
        "excel|analytics|metrics|metric|reporting|kpi|kpis|data analysis|data science|dashboards|dashboard|experiments",
    ),
    "Collaboration": (
        "collaboration|soft skills|leadership",
        "leadership|mentor|lead|manage|coach|supervise|stakeholders|collaboration|agile|scrum",
    ),
    "Tools": (
        "tools|developer tools|development tools",
        "git|github|jira|postman|vercel",
    ),
    "Other skills": ("other skills|additional skills", ""),
}


def category(term: str) -> str:
    return next(
        (
            name
            for name, (_, terms) in CATEGORIES.items()
            if term.casefold() in terms.split("|")
        ),
        "Other skills",
    )


def add_skill(facts: list[Fact], doc: UUID, term: str) -> None:
    name = category(term)
    headings = CATEGORIES[name][0].split("|")
    for f in facts:
        if f.section != "skill":
            continue
        long = f.title == "Skills" and bool(f.details)
        value = f.details if long else f.title
        heading, sep, items = value.partition(":")
        label = re.sub(
            r"[^a-z0-9]+", " ", heading.lower().replace("&", " and ")
        ).strip()
        if not sep or label not in headings:
            continue
        if term.lower() in {s.strip().lower() for s in items.split(",")}:
            return
        updated = value.rstrip(", ") + ", " + term
        if long and len(updated) <= 3000:
            f.details = updated
            return
        if not long and len(updated) <= 180:
            f.title = updated
            return
        if not f.details and len(updated) <= 3000:
            f.title, f.details = "Skills", updated
            return
    identifier = uuid5(doc, "confirmed-skills/" + name)
    if len(facts) >= 150 or any(f.id == identifier for f in facts):
        raise HTTPException(422, "No room for another skill group.")
    index = max(
        (i + 1 for i, f in enumerate(facts) if f.section == "skill"), default=len(facts)
    )
    facts.insert(
        index,
        Fact(id=identifier, section="skill", title="Skills", details=f"{name}: {term}"),
    )


def normalize_skills(body: Body, doc: UUID) -> Body:
    """Project only the old application-created list into groups without rewriting history."""
    legacy = next(
        (
            f
            for f in body.content.facts
            if f.id == uuid5(doc, "confirmed-skills")
            and f.section == "skill"
            and f.source == "manual"
            and f.title == "Skills"
        ),
        None,
    )
    if not legacy or not legacy.details or ":" in legacy.details:
        return body
    copy = body.model_copy(deep=True)
    facts = copy.content.facts
    facts.remove(legacy)
    try:
        for item in legacy.details.split(","):
            if item.strip():
                add_skill(facts, doc, item.strip())
    except HTTPException:
        return body
    return copy
