from concurrent.futures import ThreadPoolExecutor
from unittest.mock import Mock
from uuid import uuid4

import httpx
import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import event, text

from app.config.settings import Settings
from app.db.session import build_engine
from app.repositories.usage import QuotaExceeded, Usage
from app.services import gateway as ai


@pytest.fixture
def gateway(monkeypatch):
    monkeypatch.setattr(ai.time, "sleep", lambda _: None)
    return ai.Gateway(Settings(groq_api_key="fake", gemini_api_key="fake"), Mock())


def test_fallback(gateway, monkeypatch):
    send = Mock(
        side_effect=[httpx.ReadTimeout("hidden"), ("{}", 2), ('{"skill":"Python"}', 3)]
    )
    monkeypatch.setattr(ai, "request", send)
    result = gateway.generate(
        uuid4(),
        "smoke",
        "Python name@example.com +234 800 123 4567",
        ("groq", "gemini"),
        ai.SmokeReply,
    )
    assert result.skill == "Python"
    assert [call.args[0] for call in send.call_args_list] == ["groq", "groq", "gemini"]
    assert "name@" not in send.call_args.args[-1].content
    assert "4567" not in send.call_args.args[-1].content
    assert "Python" not in str(gateway.meter.mock_calls)
    assert gateway.meter.finish.call_count == 3


def test_limits(gateway, monkeypatch):
    send = Mock(return_value=('{"skill":"Python","private":true}', None))
    monkeypatch.setattr(ai, "request", send)
    with pytest.raises(PermissionError):
        gateway.generate(uuid4(), "smoke", "x", (), ai.SmokeReply)
    with pytest.raises(ValueError):
        gateway.generate(uuid4(), "smoke", "x" * 7000, ("groq",), ai.SmokeReply)
    assert not send.called
    with pytest.raises(ai.Unavailable):
        gateway.generate(uuid4(), "smoke", "x", ("gemini", "gemini"), ai.SmokeReply)
    assert send.call_count == 2
    assert all(call.args[0] == "gemini" for call in send.call_args_list)
    gateway.meter.reserve.side_effect = QuotaExceeded
    with pytest.raises(QuotaExceeded):
        gateway.generate(uuid4(), "smoke", "x", ("groq",), ai.SmokeReply)
    assert send.call_count == 2


@pytest.mark.parametrize("provider", ["groq", "gemini"])
def test_wire_format(provider, monkeypatch, gateway):
    msg = '{"skill":"Python"}'
    reply = (
        {"choices": [{"message": {"content": msg}}]}
        if provider == "groq"
        else {"candidates": [{"content": {"parts": [{"text": msg}]}}]}
    )
    post = Mock(
        return_value=httpx.Response(
            200, json=reply, request=httpx.Request("POST", "https://example.com")
        )
    )
    monkeypatch.setattr(httpx, "post", post)
    gateway.generate(uuid4(), "smoke", "Python", (provider,), ai.SmokeReply)
    assert "fake" not in post.call_args.args[0]
    assert "1024" in str(post.call_args.kwargs["json"])


def test_concurrent_quota(request):
    if not request.config.getoption("--live-neon"):
        pytest.skip("Requires disposable Neon branch")
    settings = Settings()
    assert settings.test_database_url
    engine = build_engine(settings.test_database_url)
    assert "-pooler." not in engine.url.host
    for other in (settings.database_url, settings.migration_url):
        if other:
            assert engine.url.host != build_engine(other).url.host.replace(
                "-pooler.", "."
            )
    schema = "quota_" + uuid4().hex
    uid = uuid4()
    with engine.begin() as conn:
        conn.execute(text(f"CREATE SCHEMA {schema}"))
        conn.execute(text(f"SET LOCAL search_path TO {schema}"))
        command.upgrade(Config("alembic.ini", attributes={"connection": conn}), "head")
        conn.execute(
            text(
                "INSERT INTO users (id,email,password_hash) VALUES (:id,'test@example.com','fake')"
            ),
            {"id": uid},
        )
    try:

        @event.listens_for(engine, "begin")
        def isolated(conn):
            conn.execute(text(f"SET LOCAL search_path TO {schema}"))

        meter = Usage(engine, 1)

        def attempt(_):
            try:
                key = meter.reserve(uid, "groq", "test", "smoke.v1")
                meter.finish(key, "ok", 10, 2)
                return True
            except QuotaExceeded:
                return False

        with ThreadPoolExecutor(max_workers=2) as pool:
            assert sum(pool.map(attempt, range(2))) == 1
        with engine.begin() as conn:
            assert (
                conn.scalar(text("SELECT count(*) FROM ai_events WHERE status='ok'"))
                == 1
            )
    finally:
        with engine.begin() as conn:
            conn.execute(text(f"DROP SCHEMA {schema} CASCADE"))


def test_extraction_budget_and_truncation(gateway, monkeypatch):
    assert ai.completion_budget("extract", "0: skill") == 808
    assert ai.completion_budget("extract", "x\n" * 20) == 1536
    post = Mock(
        side_effect=[
            httpx.Response(
                200,
                json={
                    "choices": [{"finish_reason": "length"}],
                    "usage": {"total_tokens": 810},
                },
                request=httpx.Request("POST", "https://example.com"),
            ),
            httpx.Response(
                200,
                json={
                    "candidates": [
                        {"content": {"parts": [{"text": '{"skill":"Python"}'}]}}
                    ]
                },
                request=httpx.Request("POST", "https://example.com"),
            ),
        ]
    )
    monkeypatch.setattr(httpx, "post", post)
    result = gateway.generate(
        uuid4(), "extract", "0: Python", ("groq", "gemini"), ai.SmokeReply
    )
    assert result.skill == "Python"
    assert post.call_args_list[0].kwargs["json"]["max_completion_tokens"] == 808
    assert (
        post.call_args_list[1].kwargs["json"]["generationConfig"]["maxOutputTokens"]
        == 808
    )
    assert gateway.meter.finish.call_args_list[0].args[1::2] == ("output_limit", 810)
