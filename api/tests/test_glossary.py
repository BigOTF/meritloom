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
                "answer": "UI means user interface.",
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


def test_graphql_without_search_and_irrelevant_answer(monkeypatch):
    def search(url, **options):
        return httpx.Response(
            200,
            request=httpx.Request("POST", url),
            json={
                "answer": "GraphQL is a type of chart.",
                "results": [{"url": "https://example.org/graphs"}],
            },
        )

    monkeypatch.setattr(httpx, "post", search)
    for key in (None, SecretStr("test")):
        result = lookup("GraphQL", key)
        assert "API" in result.meaning and "mutation" in result.meaning
        assert not result.source
