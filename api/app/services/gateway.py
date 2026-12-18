"""Single exit point for model requests. Do not log prompts or provider bodies."""

import json
import re
import time
from typing import Literal, Protocol, TypeVar
from uuid import UUID, uuid4

import httpx
from langchain_core.messages import HumanMessage, SystemMessage
from pydantic import BaseModel, ConfigDict, SecretStr

from app.config.settings import Settings
from app.prompts.registry import BOUNDARY, PROMPTS

T = TypeVar("T", bound=BaseModel)
MODELS = {"groq": "openai/gpt-oss-20b", "gemini": "gemini-3.1-flash-lite"}
OUTPUT_LIMIT = 1024


def permitted(provider: str | None) -> tuple[str, ...]:
    if provider == "auto":
        return ("groq", "gemini")
    return (provider,) if provider else ()


class Unavailable(Exception):
    pass


class Meter(Protocol):
    def reserve(
        self, user_id: UUID, provider: str, model: str, prompt: str
    ) -> UUID: ...
    def finish(
        self, event: UUID, status: str, elapsed: int, tokens: int | None
    ) -> None: ...


def redact(data: str) -> str:
    data = re.sub(r"(?i)\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b", "[email]", data)
    data = re.sub(r"(?<!\w)\+?\d[\d ().-]{7,}\d(?!\w)", "[phone]", data)
    return re.sub(r"(?i)https?://\S+", "[link]", data)


def completion_budget(task: str, data: str) -> int:
    # Reserve room for JSON structure and reasoning, then budget each line label.
    if task == "extract":
        return min(1536, 768 + 40 * len(data.splitlines()))
    return OUTPUT_LIMIT


class Truncated(ValueError):
    pass


def request(
    provider: str,
    key: SecretStr,
    system: SystemMessage,
    user: HumanMessage,
    *,
    output_limit: int = OUTPUT_LIMIT,
) -> tuple[str, int | None]:
    model = MODELS[provider]
    if provider == "groq":
        url = "https://api.groq.com/openai/v1/chat/completions"
        headers = {"Authorization": "Bearer " + key.get_secret_value()}
        body = {
            "model": model,
            "max_completion_tokens": output_limit,
            "temperature": 0,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": system.content},
                {"role": "user", "content": user.content},
            ],
        }
    else:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        headers = {"x-goog-api-key": key.get_secret_value()}
        body = {
            "systemInstruction": {"parts": [{"text": system.content}]},
            "contents": [{"role": "user", "parts": [{"text": user.content}]}],
            "generationConfig": {
                "temperature": 0,
                "maxOutputTokens": output_limit,
                "responseMimeType": "application/json",
            },
        }
    response = httpx.post(url, headers=headers, json=body, timeout=20)
    response.raise_for_status()
    value = response.json()
    if provider == "groq":
        if value["choices"][0].get("finish_reason") == "length":
            raise Truncated(value.get("usage", {}).get("total_tokens"))
        return value["choices"][0]["message"]["content"], value.get("usage", {}).get(
            "total_tokens"
        )
    if value["candidates"][0].get("finishReason") == "MAX_TOKENS":
        raise Truncated(value.get("usageMetadata", {}).get("totalTokenCount"))
    return value["candidates"][0]["content"]["parts"][0]["text"], value.get(
        "usageMetadata", {}
    ).get("totalTokenCount")


class Gateway:
    def __init__(self, settings: Settings, meter: Meter):
        self.keys = {"groq": settings.groq_api_key, "gemini": settings.gemini_api_key}
        self.meter = meter

    def generate(
        self,
        user_id: UUID,
        task: str,
        data: str,
        allowed: tuple[str, ...],
        schema: type[T],
    ) -> T:
        if not allowed or set(allowed) - MODELS.keys():
            raise PermissionError("Select permitted providers")
        version, instruction = PROMPTS[task]
        system = SystemMessage(
            content=instruction
            + " "
            + BOUNDARY
            + json.dumps(schema.model_json_schema())
        )
        user = HumanMessage(content=redact(data))
        # Conservative UTF-8 byte budget, including the schema and instructions.
        if not data.strip() or len((system.content + user.content).encode()) > 6000:
            raise ValueError("Input outside budget")
        for provider in dict.fromkeys(allowed):
            key = self.keys[provider]
            if not key or not key.get_secret_value().strip():
                continue
            for attempt in range(2):
                if attempt:
                    time.sleep(0.25)
                event = self.meter.reserve(user_id, provider, MODELS[provider], version)
                start = time.monotonic()
                status = "failed"
                tokens = None
                retry = True
                try:
                    content, total = request(
                        provider,
                        key,
                        system,
                        user,
                        output_limit=completion_budget(task, data),
                    )
                    if type(total) is int and 0 <= total < 2**31:
                        tokens = total
                    result = schema.model_validate_json(
                        content, strict=True, extra="forbid"
                    )
                    status = "ok"
                    return result
                except Truncated as exc:
                    status = "output_limit"
                    total = exc.args[0]
                    if type(total) is int and 0 <= total < 2**31:
                        tokens = total
                    retry = False
                except httpx.HTTPStatusError as error:
                    code = error.response.status_code
                    status = "rate_limited" if code == 429 else "provider_error"
                    retry = code >= 500
                except httpx.RequestError:
                    status = "network_error"
                except (ValueError, KeyError, IndexError, TypeError, AttributeError):
                    status = "invalid_output"
                finally:
                    self.meter.finish(
                        event, status, int((time.monotonic() - start) * 1000), tokens
                    )
                if not retry:
                    break
        raise Unavailable("No permitted provider returned a valid response")


class SmokeReply(BaseModel):
    model_config = ConfigDict(extra="forbid")
    skill: Literal["Python"]


class SmokeMeter:
    """Process-local budget for synthetic CLI verification only."""

    def __init__(self):
        self.remaining = 4

    def reserve(self, user_id, provider, model, prompt):
        if self.remaining <= 0:
            raise Unavailable
        self.remaining -= 1
        return uuid4()

    def finish(self, event, status, elapsed, tokens):
        print(status, elapsed, "ms", tokens, "tokens")


if __name__ == "__main__":
    gateway = Gateway(Settings(), SmokeMeter())
    failed = False
    for provider, key in gateway.keys.items():
        if not key:
            print(provider, "missing key")
            failed = True
            continue
        try:
            gateway.generate(uuid4(), "smoke", "Python", (provider,), SmokeReply)
            print(provider, "passed")
        except Unavailable:
            print(provider, "failed")
            failed = True
    raise SystemExit(int(failed))
