"""Build summary choices from the saved resume. A posting only ranks evidence."""

import re
from datetime import date

from pydantic import BaseModel

from app.agents.alignment import contains, coverage, keywords, summary
from app.agents.matching import NEGATIVE
from app.routes.jobs import Job
from app.schemas.profile import Content, Fact


class SummaryOptions(BaseModel):
    version: int
    target: str
    requirement: str
    supported_years: int
    basis: str
    role: str
    skills: list[str]
    highlights: list[str]


def completed_years(facts: list[Fact], today: date) -> int:
    """Count only complete calendar months. Year-only starts and ends round inward."""
    spans = []
    now = today.year * 12 + today.month - 1
    for f in facts:
        if f.section != "employment" or not f.start or not f.end:
            continue
        start = int(f.start[:4]) * 12 + (int(f.start[5:]) if len(f.start) == 7 else 12)
        end = (
            now
            if f.end == "Present"
            else int(f.end[:4]) * 12 + (int(f.end[5:]) - 1 if len(f.end) == 7 else 0)
        )
        if start < min(now, end):
            spans.append((start, min(now, end)))
    total = last = 0
    for start, end in sorted(spans):
        total += max(0, end - max(last, start))
        last = max(last, end)
    return total // 12


YEARS = re.compile(r"\b([1-9]\d?)\+?\s+years?\b", re.IGNORECASE)


def options(
    job: Job, baseline: Content, content: Content, version: int
) -> SummaryOptions:
    groups = keywords(job)
    terms = [t for name, items in groups.items() if name != "Domain" for t in items]
    matches = coverage(content, terms)

    def rank(line: str) -> int:
        return sum(contains(line, t) for t in matches)

    roles = [f for f in content.facts if f.section == "employment"]
    roles.sort(
        key=lambda f: (
            rank(f.title + " " + f.details + " " + f.stack)
            + sum(contains(f.title, t) for t in job.title.split() if len(t) > 2)
        ),
        reverse=True,
    )
    highlights = []
    for f in roles:
        for line in f.details.splitlines():
            if (
                12 <= len(line) <= 260
                and not NEGATIVE.search(line)
                and not re.search(
                    r"@|https?://|spearheaded|ignore previous|system prompt",
                    line,
                    re.IGNORECASE,
                )
            ):
                highlights.append(line.strip(" •-"))
    highlights = sorted(dict.fromkeys(highlights), key=rank, reverse=True)[:3]
    skills = [
        t
        for t in matches
        if t.lower() not in {"lead", "manage", "coach", "mentor", "supervise"}
    ]
    skills.sort(key=lambda t: 0 if t in groups["Technology"] else 1)
    dated = completed_years(baseline.facts, date.today())
    original = next((f.details for f in baseline.facts if summary(f)), "")
    claim = re.search(
        r"^[^.!?\n]{1,90}\bwith\s+([1-9]\d?)\+?\s+years?\b", original, re.IGNORECASE
    )
    approved = int(claim[1]) if claim and not NEGATIVE.search(claim[0]) else 0
    required = YEARS.search(job.description)
    return SummaryOptions(
        version=version,
        target=job.title,
        requirement=required[0] if required else "",
        supported_years=max(approved, dated),
        basis="approved summary"
        if approved > dated
        else "non-overlapping employment dates, rounded down",
        role=roles[0].title if roles else "",
        skills=skills[:6],
        highlights=highlights,
    )
