from datetime import date
from uuid import uuid4

from app.agents.jobs import analyze
from app.routes.jobs import Job
from app.schemas.profile import Contact, Content, Fact
from app.services.summaries import completed_years, options


def role(start, end):
    return Fact(
        id=uuid4(),
        section="employment",
        title="Developer",
        start=start,
        end=end,
        details="Built checkout pages in React.",
    )


def test_complete_months_and_overlaps():
    today = date(2025, 2, 1)
    assert (
        completed_years(
            [
                role("2021-01", "Present"),
                role("2022-03", "2029-01"),
                role("2027", "Present"),
            ],
            today,
        )
        == 4
    )
    assert completed_years([role("2021", "2025"), role("2019", None)], today) == 3
    assert completed_years([], today) == 0


def test_role_summary():
    jd = "10+ years of experience required. Required skills: React, SQL."
    job = Job(
        id=uuid4(), description=jd, title="Senior engineer", requirements=analyze(jd)
    )
    data = Content(
        contact=Contact(),
        facts=[
            role("2022", "2024"),
            Fact(
                id=uuid4(),
                section="goal",
                title="Summary",
                details="Software engineer with 3+ years of experience.",
            ),
        ],
    )
    result = options(job, data, data, 3)
    assert result.supported_years == 3 and result.requirement == "10+ years"
    assert result.role == "Developer" and result.skills == ["React"]
    assert result.highlights == ["Built checkout pages in React."]
    empty = Content(contact=Contact(), facts=[])
    assert options(job, empty, empty, 1).supported_years == 0
