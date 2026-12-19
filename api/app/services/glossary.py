import re
from urllib.parse import urlsplit

import httpx
from pydantic import BaseModel, ConfigDict, Field, SecretStr

from app.agents.alignment import PATTERNS

DEFINITIONS = {
    "graphql": "GraphQL lets an app ask an API for exactly the data it needs. For example, a product page could request just a name and price. Have you written a query, mutation or resolver?",
    "javascript": "JavaScript makes websites interactive. Have you used it to validate a form or load content without refreshing the page?",
    "python": "Python is a programming language used for automation, data analysis and web services. Have you written a script or built an API with it?",
    "next.js": "Next.js is a React framework. Examples include building page routes, rendering pages on a server or optimizing images.",
    "node.js": "Node.js runs JavaScript outside the browser. Think of a server endpoint or a command-line tool you wrote.",
    "docker": "Docker packages applications and dependencies into containers. Have you built an image or run services with Docker Compose?",
    "html": "HTML defines the structure of web pages, including headings, forms and navigation.",
    "css": "CSS controls how web pages look and adapt to different screens. Have you styled components or built layouts?",
    "tailwind": "Tailwind CSS provides small utility classes for styling web pages. Think of a responsive page you built with those classes.",
    "git": "Git tracks changes to code. Have you created branches, committed work or resolved a merge conflict?",
    "aws": "Amazon Web Services provides cloud computing tools. Examples include storing files in S3 or deploying a service on EC2.",
    "azure": "Microsoft Azure provides cloud services such as hosting, databases and storage.",
    "kubernetes": "Kubernetes manages containerized applications. Have you configured deployments or scaled running services?",
    "postgresql": "PostgreSQL is a relational database. Have you created tables, written queries or added indexes in Postgres?",
    "mongodb": "MongoDB stores data in documents. Think of a collection you designed or searched.",
    "redis": "Redis stores data in memory. It is often used to cache results or manage queues.",
    "fastapi": "FastAPI is a Python framework for building APIs. Have you created routes or validated requests with it?",
    "django": "Django is a Python web framework that includes tools for database models, page rendering and authentication.",
    "angular": "Angular is a web framework for building applications with components and TypeScript.",
    "vue": "Vue is a JavaScript framework for building interactive interfaces using components.",
    "rust": "Rust is a programming language focused on performance and memory safety.",
    "go": "Go is a programming language often used for backend services and command-line tools.",
    "java": "Java is a programming language commonly used for backend systems and Android applications.",
    "c#": "C# is a programming language used with .NET for web services, desktop applications and games.",
    "c++": "C++ is a programming language often used for performance-sensitive software such as engines and embedded systems.",
    "linux": "Linux is an operating system family. Examples include managing services, permissions and shell scripts.",
    "excel": "Microsoft Excel is a spreadsheet application. Have you used formulas, pivot tables or charts for analysis?",
    "agile": "Agile teams deliver work in small steps and adapt to feedback. Think of how you planned and reviewed each release.",
    "scrum": "Scrum organizes teamwork into short sprints with planning, reviews and retrospectives.",
    "testing": "Testing checks that software behaves as expected. Have you written tests or run through user journeys to find bugs?",
    "ai": "AI means artificial intelligence. A work example could be integrating a model into a product feature.",
    "ml": "Machine learning uses patterns in data to make predictions. Examples include training or evaluating a classification model.",
    "llm": "A large language model processes or generates text. Have you integrated a model into an app or evaluated its responses?",
    "rag": "Retrieval-augmented generation finds relevant information before asking a model to answer. Think of a chat tool that searches documents.",
    "design systems": "A design system is a shared set of interface components and rules. Have you built reusable buttons, typography or layout guidelines?",
    "product design": "Product design turns user needs into usable features. Think of a user flow you designed and tested.",
    "performance": "Performance describes how efficiently a system runs. Examples include reducing page load time or speeding up a query.",
    "data analysis": "Data analysis means using information to answer a question. Have you compared trends or used results to guide a decision?",
    "collaboration": "Collaboration means working with other people toward a shared outcome. Think about how you worked with designers or teammates.",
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
    canonical = {
        "apis": "api",
        "tailwind css": "tailwind",
        "react.js": "react",
        "llms": "llm",
        "design system": "design systems",
    }.get(word, word)
    fallback = Explanation(
        meaning=DEFINITIONS.get(
            canonical,
            "I couldn’t verify a definition for this term. You can skip it without adding it to your resume.",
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
        "graphql": "GraphQL API query language",
        "rust": "Rust programming language",
        "react": "React JavaScript library",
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
        if not re.search(
            r"(?<!\w)" + re.escape(word) + r"(?!\w)", answer, re.IGNORECASE
        ) or re.search(
            r"ignore previous|cannot (?:answer|find)|no (?:information|results)|as an ai",
            answer,
            re.IGNORECASE,
        ):
            return fallback
        if word == "graphql" and not re.search(
            r"\b(?:api|query|queries|schema)\b", answer, re.IGNORECASE
        ):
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
                return Explanation(
                    meaning=DEFINITIONS.get(canonical, answer.strip()[:650]), source=url
                )
    except (httpx.HTTPError, ValueError, AttributeError, TypeError):
        pass
    return fallback
