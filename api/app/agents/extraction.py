import re
from collections.abc import Callable, Iterator
from typing import Literal, TypedDict
from uuid import uuid4, uuid5

from langgraph.graph import END, START, StateGraph
from langsmith import tracing_context
from pydantic import BaseModel, Field, ValidationError

from app.schemas.profile import Contact, Content, Fact


class Label(BaseModel):
    line: int
    section: Literal[
        "employment",
        "education",
        "project",
        "certification",
        "skill",
        "achievement",
        "goal",
    ]


class Labels(BaseModel):
    items: list[Label] = Field(max_length=150)


class State(TypedDict, total=False):
    lines: list[str]
    labels: list[Label]
    total_batches: int
    facts: list[Fact]


def batches(lines: list[str]) -> Iterator[list[str]]:
    # Leave room for the gateway schema, prompt and numbered prefixes.
    group = []
    size = 0
    for line in lines:
        cost = len(line.encode()) + 6
        if group and (len(group) >= 20 or size + cost > 3600):
            yield group
            group = []
            size = 0
        group.append(line)
        size += cost
    if group:
        yield group


HEADINGS = {
    "employment": r"(?:(?:professional|work|relevant) )?(?:experience|employment|work history)",
    "education": r"education|academic background",
    "project": r"(?:selected |personal )?projects?",
    "skill": r"(?:technical |core |professional )?skills?|technologies|tools",
    "achievement": r"achievements?|awards?|accomplishments?",
    "certification": r"certifications?|certificates?",
    "goal": r"(?:professional )?summary|objective|career goal",
}


MONTHS = [
    "jan",
    "feb",
    "mar",
    "apr",
    "may",
    "jun",
    "jul",
    "aug",
    "sep",
    "oct",
    "nov",
    "dec",
]
MONTH = r"(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)"
DATE = rf"(?:{MONTH}\.?\s+)?[12]\d{{3}}(?:-(?:0[1-9]|1[0-2]))?"
ROLE = re.compile(
    rf"(?P<title>[^|]{{1,180}}?)(?:,\s+| +at +| *\| *)(?P<company>[^|]{{1,180}}?)"
    rf"(?:\s*[|,]\s*|\s+)(?P<start>{DATE})\s*(?:[-–—]|to)\s*(?P<end>{DATE}|present|current|now)",
    re.IGNORECASE,
)
BULLET = re.compile(r"^(?:[•●▪◦\x7f]|[-*]\s)\s*")


def contact_scan(line: str) -> str:
    # Year ranges can look like phone numbers to the privacy filter.
    return re.sub(
        r"(?<!\d)[12]\d{3}(?:-\d\d)?\s*-\s*[12]\d{3}(?:-\d\d)?(?!\d)", "DATE", line
    )


def normalize_date(value: str) -> str:
    if value.lower() in {"present", "current", "now"}:
        return "Present"
    if value[0].isdigit():
        return value
    month, year = value.split()
    return f"{year}-{MONTHS.index(month[:3].lower()) + 1:02}"


def role_fact(header: re.Match[str], block: list[str], count: int) -> Fact:
    paragraphs: list[str] = []
    stack = ""
    if count < len(block):
        first = block[count]
        explicit = re.match(
            r"^(?:tech(?:nology)? stack|technologies|stack|tools):\s*(.+)",
            first,
            re.IGNORECASE,
        )
        if explicit:
            stack = explicit[1]
        elif (
            not BULLET.match(first)
            and first.count(",") >= 2
            and all(len(item.split()) <= 3 for item in first.split(","))
            and not first.endswith(".")
        ):
            stack = first
        if stack and len(stack) <= 500:
            count += 1
        else:
            stack = ""
    for line in block[count:]:
        if BULLET.match(line):
            paragraphs.append(BULLET.sub("", line))
        elif paragraphs and not paragraphs[-1].endswith((".", "!", "?")):
            paragraphs[-1] += " " + line
        else:
            paragraphs.append(line)
    return Fact(
        id=uuid4(),
        section="employment",
        title=header["title"],
        stack=stack,
        organization=header["company"],
        start=normalize_date(header["start"]),
        end=normalize_date(header["end"]),
        details="\n".join(paragraphs),
        source="resume",
        evidence="\n".join(block),
    )


def role_header(lines: list[str], index: int) -> tuple[re.Match[str], int] | None:
    """Only extend a header for a wrapped date or an explicit delimiter."""
    line = lines[index]
    if BULLET.match(line) or re.match(
        r"^(?:built|led|created|designed|developed|managed|implemented|worked|supported|improved|delivered|maintained|started|fixed|reduced|increased)\s",
        line,
        re.IGNORECASE,
    ):
        return None
    for size in range(1, 4):
        match = ROLE.fullmatch(line)
        if match and match["title"].strip() and match["company"].strip():
            return match, size
        if index + size >= len(lines) or line.endswith((".", "!", "?")):
            break
        following = lines[index + size]
        if BULLET.match(following) or not (
            re.match(
                rf"^(?:[|,–—-]|{MONTH}\.?\s|[12]\d{{3}}\b|present$|now$|current$)",
                following,
                re.IGNORECASE,
            )
            or line.endswith(("|", ",", "–", "—", "-"))
        ):
            break
        line += " " + following
    return None


def split_roles(lines: list[str]) -> tuple[list[Fact], list[str]]:
    """Read whole experience blocks before any provider batch can split a job."""
    roles: list[Fact] = []
    remaining = []
    index = 0
    while index < len(lines):
        heading = lines[index].rstrip(":").strip()
        if not re.fullmatch(HEADINGS["employment"], heading, re.IGNORECASE):
            remaining.append(lines[index])
            index += 1
            continue
        start = index
        index += 1
        headers = []
        while index < len(lines):
            line = lines[index]
            if any(
                re.fullmatch(pattern, line.rstrip(":").strip(), re.IGNORECASE)
                for pattern in HEADINGS.values()
            ):
                break
            header = role_header(lines, index)
            if header:
                match, size = header
                headers.append((index, match, size))
                index += size
            else:
                index += 1
        if not headers:
            remaining.extend(lines[start:index])
            continue
        remaining.extend(lines[start + 1 : headers[0][0]])
        for i, (pos, match, size) in enumerate(headers):
            stop = headers[i + 1][0] if i + 1 < len(headers) else index
            roles.append(role_fact(match, lines[pos:stop], size))
    return roles, remaining


def repair_imports(content: Content) -> Content:
    """Reinterpret untouched fallback records without modifying stored revisions."""
    facts = []
    for fact in content.facts:
        if (
            fact.section != "employment"
            or fact.title != "Work experience"
            or fact.source != "resume"
            or not fact.evidence
            or fact.start
            or fact.end
            or fact.stack
            or fact.organization
        ):
            facts.append(fact)
            continue
        lines = fact.evidence.splitlines()
        if fact.details != "\n".join(BULLET.sub("", line) for line in lines).strip():
            facts.append(fact)
            continue
        try:
            parsed, unused = split_roles(["Work experience", *lines])
        except ValueError:
            parsed, unused = [], lines
        if not parsed or unused:
            facts.append(fact)
            continue
        for i, role in enumerate(parsed):
            role.id = uuid5(fact.id, str(i)) if i else fact.id
            facts.append(role)
    if len(facts) > 150 or len({f.id for f in facts}) != len(facts):
        return content
    return content.model_copy(update={"facts": facts})


def local_labels(payload: str) -> Labels:
    section = None
    items = []
    for index, line in enumerate(payload.splitlines()):
        source = line.partition(": ")[2]
        title, _, rest = source.partition(":")
        heading = next(
            (
                k
                for k, pattern in HEADINGS.items()
                if re.fullmatch(pattern, title.strip(), re.IGNORECASE)
            ),
            None,
        )
        if heading:
            section = heading
            if not rest.strip():
                continue
        if section:
            items.append(Label(line=index, section=section))
    return Labels(items=items)


WEB = re.compile(
    r"(?i)(?<![\w@./-])(?:https?://(?:[a-z0-9-]+\.)+[a-z]{2,}|(?:[a-z0-9-]+\.)+(?:com|org|net|dev|app|io|me|co|tech|site|design|xyz|ai|ng|uk|page|portfolio|info|cloud|us|ca|de|in|pro|online|studio|codes|space))\b(?:[/?#][^\s<>|]*)?"
)


def header_links(lines: list[str]) -> dict[str, str]:
    links = {}
    for line in lines[:10]:
        if any(
            re.fullmatch(p, line.partition(":")[0].strip(), re.IGNORECASE)
            for p in HEADINGS.values()
        ):
            break
        for match in WEB.finditer(line):
            link = match[0].rstrip(".,;)")
            if len(link) > 500:
                continue
            host = (
                re.sub("^https?://", "", link.lower())
                .split("/")[0]
                .removeprefix("www.")
            )
            field = {"github.com": "github", "linkedin.com": "linkedin"}.get(
                host, "website"
            )
            links.setdefault(field, link)
    return links


def group_sections(lines: list[str]) -> list[Fact]:
    """Keep wrapped lines and bullet lists with their source heading."""
    blocks: list[tuple[str, list[str]]] = []
    section = ""
    for line in lines:
        prefix, sep, rest = line.partition(":")
        kind = next(
            (
                k
                for k, p in HEADINGS.items()
                if re.fullmatch(p, prefix.strip(), re.IGNORECASE)
            ),
            None,
        )
        if kind:
            section = kind
            if not rest.strip():
                continue
            line = rest.strip()
        if not section:
            continue
        previous = blocks[-1][1] if blocks and blocks[-1][0] == section else []
        bullet = BULLET.match(line)
        continuation = previous and (
            section in {"goal", "employment"}
            or (
                section == "education"
                and (
                    bullet
                    or (
                        "|" in previous[0]
                        and "|" not in line
                        and not re.match(
                            r"(?i)^(?:b\.?sc|m\.?sc|b\.?tech|ph\.?d|bachelor|master|diploma|associate)\b",
                            line,
                        )
                    )
                )
            )
            or (
                section == "skill"
                and not sep
                and (previous[-1].endswith(",") or ":" in previous[0])
            )
            or (
                section == "project"
                and (
                    bullet
                    or WEB.fullmatch(line)
                    or (
                        line.lower().startswith(("url:", "live:", "demo:", "github:"))
                        and WEB.search(line)
                    )
                    or ("|" not in line and not sep and not previous[-1].endswith("."))
                )
            )
        )
        if continuation:
            previous.append(line)
        else:
            blocks.append((section, [line]))
    facts = []
    for kind, block in blocks:
        source = "\n".join(block)
        url = ""
        if kind == "project":
            for index, line in enumerate(block):
                match = WEB.search(line)
                if (
                    match
                    and len(match[0]) <= 500
                    and (
                        index == 0
                        or WEB.fullmatch(line)
                        or line.lower().startswith(
                            ("url:", "live:", "demo:", "github:")
                        )
                    )
                ):
                    url = match[0].rstrip(".,;)")
                    block[index] = (
                        (line[: match.start()] + line[match.end() :]).strip(" |–-")
                        if index == 0
                        else line[match.end() :].strip(" |–-")
                    )
                    break
        title = block[0]
        stack = ""
        details = []
        if kind in {"goal", "employment"}:
            title = "Summary" if kind == "goal" else "Work experience"
            details = block
        elif kind == "skill":
            title = " ".join(block)
        else:
            if kind == "project" and "|" in title:
                title, _, stack = title.partition("|")
                stack, _, link = stack.partition("|")
                stack = stack.strip()
                if link.strip():
                    details.append(link.strip())
            details.extend(block[1:])
        if kind in {"education", "project"}:
            joined: list[str] = []
            for line in details:
                if not line.strip():
                    continue
                if (
                    joined
                    and not BULLET.match(line)
                    and not joined[-1].endswith((".", "?", "!"))
                ):
                    joined[-1] += " " + line
                else:
                    joined.append(line)
            details = joined
        if kind == "skill" and len(title) > 180:
            title = "Skills"
            details = [" ".join(block)]
        if len(title) > 180 or not title.strip():
            title = kind.capitalize()
            details = block
        facts.append(
            Fact(
                id=uuid4(),
                section=kind,
                url=url,
                title=title,
                stack=stack,
                details="\n".join(BULLET.sub("", item) for item in details),
                source="resume",
                evidence=source,
            )
        )
    return facts


class Extraction(Content):
    total_batches: int = Field(ge=1, le=16)


def extract(text: str, classify: Callable[[str], Labels]) -> Content:
    page = extract_page(text, classify, None)
    return Content(contact=page.contact, facts=page.facts)


def extract_page(
    text: str, classify: Callable[[str], Labels], batch: int | None
) -> Extraction:
    lines = [s.strip() for s in text.splitlines() if s.strip()]
    email = re.search(r"[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}", text)
    phone = re.search(r"(?<!\w)\+?\d[\d ().-]{8,}\d(?!\w)", contact_scan(text))
    first = lines[0] if lines else ""
    name = (
        first
        if re.fullmatch(r"[^\d@,:|]{2,60}", first)
        and len(first.split()) in range(2, 5)
        and not any(
            re.fullmatch(pattern, first, re.IGNORECASE) for pattern in HEADINGS.values()
        )
        else ""
    )
    try:
        contact = Contact(
            name=name,
            email=email[0] if email else None,
            phone=phone[0] if phone and len(phone[0]) < 45 else "",
        )
    except ValidationError:
        contact = Contact(name=name)
    contact = contact.model_copy(update=header_links(lines))
    if classify is local_labels:
        if batch not in (None, 0):
            raise ValueError("Invalid batch")
        # Local import keeps portfolio links and never calls a model.
        roles, remaining = split_roles([s for s in lines if s != name])
        return Extraction(
            contact=contact, facts=roles + group_sections(remaining), total_batches=1
        )
    safe = [
        s
        for s in lines
        if s != name
        and not WEB.search(s)
        and not re.search(
            r"@|https?://|\+?\d[\d ().-]{8,}\d|ignore .*instructions|system prompt|^address:",
            contact_scan(s),
            re.IGNORECASE,
        )
    ]

    roles, safe = split_roles(safe)
    if not safe and roles and batch not in (None, 0):
        raise ValueError("Invalid batch")

    # Split unusually long unbroken lines without rewriting their evidence.
    safe = [
        part
        for line in safe
        for i in range(0, len(line), 880)
        if (part := line[i : i + 880].strip())
    ]

    def label(state: State):
        labels = []
        offset = 0
        groups = list(batches(state["lines"]))
        if len(groups) > 16:
            raise ValueError("Too many batches")
        if batch is not None and not 0 <= batch < len(groups):
            raise ValueError("Invalid batch")
        for index, group in enumerate(groups):
            if batch is not None and index != batch:
                offset += len(group)
                continue
            payload = "\n".join(f"{i}: {line}" for i, line in enumerate(group))
            for item in classify(payload).items:
                if 0 <= item.line < len(group):
                    labels.append(item.model_copy(update={"line": item.line + offset}))
            offset += len(group)
        return {"labels": labels, "total_batches": len(groups)}

    def verify(state: State):
        seen = set()
        facts = []
        for item in state["labels"]:
            if not 0 <= item.line < len(safe) or item.line in seen:
                continue
            if roles and item.section == "employment":
                # The bounded work section has already been consumed.
                continue
            seen.add(item.line)
            source = safe[item.line]
            if len(source) > 3000:
                continue
            facts.append(
                Fact(
                    id=uuid4(),
                    section=item.section,
                    title=source[:180],
                    details=source if len(source) > 180 else "",
                    source="resume",
                    evidence=source,
                )
            )
        return {"facts": facts}

    graph = StateGraph(State)
    graph.add_node("classify", label)
    graph.add_node("verify", verify)
    graph.add_edge(START, "classify")
    graph.add_edge("classify", "verify")
    graph.add_edge("verify", END)
    with tracing_context(enabled=False):
        result = graph.compile().invoke({"lines": safe}) if safe else {"facts": []}
    return Extraction(
        contact=contact,
        facts=(roles if batch in (None, 0) else []) + result["facts"],
        total_batches=result.get("total_batches", 1),
    )
