"""Extractive resume edits and reproducible job keyword coverage."""

import re
from uuid import uuid5

from pydantic import BaseModel

from app.agents.matching import ALIASES, NEGATIVE
from app.agents.tailoring import candidate
from app.routes.jobs import Job
from app.schemas.profile import Content, Fact

GROUPS = {
    "Leadership": r"leadership|lead|manage|mentor|coach|supervise|collaboration|stakeholders?",
    "Data & metrics": r"metrics?|analytics|data analysis|data science|sql|reporting|performance|kpis?|experiments?|dashboards?",
    "Product": r"product design|design systems?|ux|ui|accessibility|roadmap|customer research|usability|conversion|research",
    "Domain": r"fintech|insurance|banking|payments|healthcare|e-commerce|retail|education|saas|marketplace|security|finance",
    "Technology": r"responsive|frontend architecture|tailwind(?: css)?|graphql|angular|vue|redis|mongodb|fastapi|django|linux|agile|scrum|testing|python|typescript|javascript|react(?:\.js)?|next\.js|node\.js|aws|docker|git|apis?|java|go|html|css|ai|ml|llms?|rag|postgresql|kubernetes|azure|figma|excel|rust|c\+\+|c#",
}
PATTERNS = {
    k: re.compile(r"(?<![\w+#])(?:" + v + r")(?![\w+#])", re.IGNORECASE)
    for k, v in GROUPS.items()
}


NOTICE = re.compile(
    r"\b(?:committed to diversity|equal opportunit(?:y|ies)|rates of pay|"
    r"equivalent qualifications|more or less experience can apply|"
    r"employment agency|wish to apply|privacy (?:notice|policy)|"
    r"data protection notice|reasonable accommodations?|non-discrimination)\b",
    re.IGNORECASE,
)


class Attempt(BaseModel):
    label: str
    score: int | None
    kept: bool


class Alignment(BaseModel):
    before: int | None
    after: int | None
    total: int
    hits: int
    groups: dict[str, list[str]]
    strong: list[str]
    missing: list[str]
    priorities: list[str]
    changes: list[str]
    iterations: list[Attempt]
    questions: list[str]


def keywords(job: Job) -> dict[str, list[str]]:
    groups = {name: [] for name in GROUPS}
    seen = set()
    for req in sorted(job.requirements, key=lambda item: item.kind != "required"):
        notice = NOTICE.search(req.excerpt)
        term_text = req.term
        if notice:
            offset = req.excerpt.find(req.term)
            if offset < 0 or offset >= notice.start():
                continue
            term_text = req.term[: notice.start() - offset]
        raw = re.sub(
            r"(?<=[a-z])(?=Experience|Hybrid|Requirements|Responsibilities)",
            " ",
            term_text.strip(),
        )
        matches = [
            (name, m[0]) for name, rx in PATTERNS.items() for m in rx.finditer(raw)
        ]
        # Keep unfamiliar named tools in explicit skill lists, never arbitrary prose.
        if (
            not matches
            and req.kind in {"required", "preferred"}
            and re.fullmatch(r"[A-Z][A-Za-z0-9.+#-]{1,32}", raw)
            and raw.lower()
            not in {
                "pi",
                "qualifications",
                "training",
                "inclusion",
                "diversity",
                "equity",
                "experience",
                "skills",
                "disclose",
                "requirements",
                "preferred",
                "required",
            }
        ):
            matches = [("Technology", raw)]
        for name, term in matches:
            if term and term.casefold() not in seen and len(seen) < 70:
                seen.add(term.casefold())
                groups[name].append(term)
    return groups


def contains(text: str, term: str) -> bool:
    return bool(
        re.search(r"(?<![\w+#])" + re.escape(term) + r"(?![\w+#])", text, re.IGNORECASE)
    )


def evidence_text(f: Fact) -> str:
    text = f"{f.degree}\n{f.title}\n{f.details}\n{f.stack}"
    if f.section == "skill":
        return re.sub(r"(?m)^[^:\n]{1,48}:\s*", "", text)
    return text


def coverage(content: Content, terms: list[str]) -> list[str]:
    clauses = [
        line
        for f in content.facts
        if f.section != "goal" or summary(f)
        for line in re.split(r"[;\n]|\.\s+", evidence_text(f))
        if line and not NEGATIVE.search(line)
    ]
    return [term for term in terms if any(contains(line, term) for line in clauses)]


def summary(f: Fact) -> bool:
    return (
        f.section == "goal"
        and f.title.casefold() in {"summary", "professional summary"}
        and bool(f.details)
    )


def direct(text: str) -> str:
    text = re.sub(r"\bspearheaded\b", "led", text, flags=re.IGNORECASE)
    text = re.sub(r"^led\b", "Led", text)
    text = re.sub(
        r"^(?:I was |Was )?responsible for (building|designing|testing|managing|"
        r"implementing|maintaining|developing|automating|supporting)\b",
        lambda m: "Responsible for " + m[1],
        text,
        flags=re.IGNORECASE,
    )
    return re.sub(
        r"^I (built|designed|implemented|led|managed|created|developed|tested|"
        r"improved|automated|reduced|supported|maintained|delivered|optimized|"
        r"collaborated|contributed|assisted|increased|wrote|deployed)\b",
        lambda m: m[1].capitalize(),
        text,
        flags=re.IGNORECASE,
    )


def bullets(f: Fact, terms: list[str], diverse: bool) -> str:
    lines = []
    links = []
    for line in f.details.splitlines():
        if not line.strip():
            continue
        if f.section == "project" and re.fullmatch(r"https?://\S+", line.strip()):
            links.append(line.strip())
            continue
        # Keep wrapped PDF text with the bullet it completes.
        if lines and not lines[-1].endswith((".", "!", "?")) and line[0].islower():
            lines[-1] += " " + line.strip()
        else:
            lines.append(direct(line.strip()))
    if f.section == "project" and len(lines) == 1:
        lines = re.split(r"(?<=[.!?])\s+(?=[A-Z])", lines[0], maxsplit=1)
    ranked = []
    available = set(terms)
    limit = 6 if f.section == "employment" else 2
    scored = [
        (line, {term for term in terms if contains(line, term)})
        for line in dict.fromkeys(lines)
    ]
    while scored and len(ranked) < limit:
        best = max(
            range(len(scored)),
            key=lambda i: (
                len(scored[i][1] & available),
                bool(
                    re.search(r"\d+(?:\.\d+)?(?:%|x\b| ms\b| hours?\b)", scored[i][0])
                ),
            ),
        )
        line, hits = scored.pop(best)
        ranked.append(line)
        if diverse:
            available -= hits
    if links:
        if not ranked:
            return f.details
        ranked[-1] += " " + " ".join(links)
    return "\n".join(ranked)


def expand(text: str, terms: list[str]) -> str:
    for group in ALIASES:
        for term in terms:
            if term.casefold() != group[0] or contains(text, term):
                continue
            for alias in group[1:]:
                if alias not in {"js", "ts", "aws", "postgres"}:
                    continue
                text = re.sub(
                    r"(?<![\w+#])" + alias + r"(?![\w+#])",
                    lambda m, term=term: term + " (" + m[0] + ")",
                    text,
                    count=1,
                    flags=re.IGNORECASE,
                )
                if contains(text, term):
                    break
    return text


def optimize(
    job: Job, baseline: Content, ranked: Content, include_summary: bool
) -> tuple[Content, Alignment]:
    groups = keywords(job)
    terms = [term for values in groups.values() for term in values]
    source = {f.id: f for f in baseline.facts}

    def score(hits):
        return round(100 * len(hits) / len(terms)) if terms else None

    initial = coverage(baseline, terms)
    best = baseline
    hits = initial
    notes = []
    for step in range(1, 4):
        trial = baseline.model_copy(deep=True)
        trial.facts = [
            source[f.id].model_copy(deep=True) for f in ranked.facts if f.id in source
        ]
        for f in trial.facts:
            if f.section in {"employment", "project"}:
                f.details = bullets(f, terms, step >= 2)
            elif f.section == "skill":
                f.title = candidate(f, terms).title
            elif summary(f):
                f.details = direct(" ".join(f.details.split()))
            if step >= 3 and (
                f.section == "skill"
                or summary(f)
                or f.section in {"employment", "project"}
            ):
                title = expand(f.title, terms) if f.section == "skill" else f.title
                details = (
                    expand(f.details, terms) if f.section == "skill" else f.details
                )
                if len(title) <= 180 and len(details) <= 3000:
                    f.title, f.details = title, details
        if (
            include_summary
            and not any(summary(f) for f in trial.facts)
            and len(trial.facts) < 150
        ):
            role = max(
                (f for f in trial.facts if f.section == "employment" and f.details),
                key=lambda f: sum(
                    contains(f.title + " " + f.details, t) for t in terms
                ),
                default=None,
            )
            if role:
                excerpt = role.details.splitlines()[0]
                text = f"{role.title}.\n{excerpt}"
                if len(text) <= 3000:
                    trial.facts.insert(
                        0,
                        Fact(
                            id=uuid5(role.id, "summary"),
                            section="goal",
                            title="Summary",
                            details=text,
                            source=role.source,
                            evidence=str(role.id),
                        ),
                    )
        matched = coverage(trial, terms)
        accepted = len(matched) > len(hits) or (step == 1 and len(matched) == len(hits))
        if accepted:
            best, hits = trial, matched
        label = [
            "Rank approved evidence",
            "Diversify bullet coverage",
            "Expand supported abbreviations",
        ][step - 1]
        notes.append(Attempt(label=label, score=score(matched), kept=accepted))
        if not terms or (score(hits) or 0) == 100:
            break
    return best, rescore(job, baseline, best, notes)


def rescore(
    job: Job, baseline: Content, best: Content, notes: list[Attempt] | None = None
) -> Alignment:
    groups = keywords(job)
    terms = [term for values in groups.values() for term in values]
    source = {f.id: f for f in baseline.facts}
    initial = coverage(baseline, terms)
    hits = coverage(best, terms)

    def score(values):
        return round(100 * len(values) / len(terms)) if terms else None

    if notes is None:
        notes = [Attempt(label="Your confirmed evidence", score=score(hits), kept=True)]
    gaps = [t for t in terms if t not in hits]
    questions = []
    for f in best.facts:
        if f.section == "project" and len(f.details.splitlines()) < 2:
            questions.append(
                f"What other contribution or outcome can you verify for {f.title}?"
            )
    if gaps:
        questions.extend(
            f"Where, if anywhere, did you use {term}, and what did you deliver?"
            for term in gaps[:3]
        )
        questions.extend(
            [
                f"What was your specific responsibility related to {gaps[0]}?",
                f"What result can you verify for that work on {gaps[0]}?",
            ]
        )
    priorities = [
        f"Add a concrete example of {term} only if you have one." for term in gaps[:5]
    ]
    priorities.extend(
        [
            "Lead with the closest matching role.",
            "Check that each project describes your own contribution.",
            "Use the posting’s terminology only where accurate.",
            "Include a measured result if you can verify it.",
            "Check titles and dates against the original.",
        ]
    )
    changes = []
    if [f.id for f in baseline.facts] != [f.id for f in best.facts if f.id in source]:
        changes.append("Prioritized entries linked to the posting.")
    for f in best.facts:
        if f.id not in source:
            changes.append(
                "Added confirmed skills."
                if f.section == "skill"
                else "Added a summary from an approved role."
            )
        elif f != source[f.id]:
            changes.append(f"Updated {f.section} · {source[f.id].title}")
    return Alignment(
        before=score(initial),
        after=score(hits),
        total=len(terms),
        hits=len(hits),
        groups=groups,
        strong=hits,
        missing=gaps,
        priorities=priorities[:5],
        changes=changes,
        iterations=notes,
        questions=questions[:3],
    )
