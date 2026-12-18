from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.main import mount_web


def test_deep_link(tmp_path):
    page = tmp_path / "nested"
    page.mkdir()
    (page / "index.html").write_text("nested page")
    app = FastAPI()
    mount_web(app, tmp_path)
    with TestClient(app) as client:
        assert client.get("/nested").text == "nested page"
        assert client.get("/missing").status_code == 404
