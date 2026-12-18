from uuid import uuid4

import pytest
from pydantic import ValidationError
from sqlalchemy import text

from app.schemas.profile import Content

fact = {
    "id": str(uuid4()),
    "title": "Tutor",
    "section": "employment",
    "start": "2022",
    "end": "2023-01",
}
content = {
    "contact": {},
    "facts": [fact, {**fact, "id": str(uuid4()), "start": "2022-03"}],
}


def test_dates_and_ids():
    Content.model_validate(content)
    for facts in [
        [fact, fact],
        [dict(fact, start="2024")],
        [dict(fact, end="2023-13")],
    ]:
        with pytest.raises(ValidationError):
            Content(contact={}, facts=facts)


def test_profile(live):
    client, conn = live
    root = "/api/profile"
    login = {"email": "person@example.com", "password": "A1!fictional passphrase"}
    client.post("/api/auth/register", json=login)
    assert client.get(root).json() is None
    first = client.post(root, json=content).json()
    ref = {"id": first["id"], "version": 1}
    assert client.post(root + "/approve", json=ref).json()["approved_version"] == 1
    changed = ref | {"content": {"contact": {}, "facts": []}}
    assert client.put(root, json=changed).json()["approved_version"] == 1
    assert client.put(root, json=changed).status_code == 409
    assert len(client.get(root + "/approved/1").json()["facts"]) == 2
    client.post("/api/auth/register", json=login | {"email": "two@example.com"})
    assert client.put(root, json=changed).status_code == 404
    assert client.get(root + "/approved/1").status_code == 404
    client.post("/api/auth/login", json=login)
    assert client.request("DELETE", root, json=ref | {"version": 2}).status_code == 204
    assert conn.scalar(text("SELECT count(*) FROM profile_revisions")) == 0
