import httpx
from pydantic import SecretStr

from app.services.glossary import lookup


def test_local_and_private(monkeypatch):
    def forbidden(*args, **kwargs):
        raise AssertionError("Unexpected request")

    monkeypatch.setattr(httpx, "post", forbidden)
    assert "user interface" in lookup("UI", None).meaning
    assert not lookup("Private Company", SecretStr("test")).source


def test_search(monkeypatch):
    def search(url, **options):
        assert "UI (user interface)" in options["json"]["query"]
        assert options["json"]["search_depth"] == "basic"
        return httpx.Response(
            200,
            request=httpx.Request("POST", url),
            json={
                "answer": "A helpful definition.",
                "results": [
                    {"url": "javascript:bad"},
                    {"url": "https://example.org/guide"},
                ],
            },
        )

    monkeypatch.setattr(httpx, "post", search)
    assert lookup("UI", SecretStr("test")).source == "https://example.org/guide"

    def timeout(*args, **kwargs):
        raise httpx.ReadTimeout("timeout")

    monkeypatch.setattr(httpx, "post", timeout)
    assert "user interface" in lookup("UI", SecretStr("test")).meaning
