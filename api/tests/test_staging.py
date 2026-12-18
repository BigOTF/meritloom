from secrets import token_urlsafe

from pydantic import SecretStr
from sqlalchemy import text


def test_staging(live):
    c, conn = live
    config = c.app.state.settings
    config.staging = True
    path = "/api/auth/register"
    data = {"email": "operator@example.com", "password": "Aa1!" + token_urlsafe()}
    assert c.post(path, json=data).status_code == 403
    token = token_urlsafe(32)
    config.staging_invite = SecretStr(token)
    config.staging_email = data["email"]
    assert c.post(path, json=data).status_code == 403
    headers = {"X-Staging-Invite": token}
    assert (
        c.post(
            path, json=data | {"email": "wrong@example.com"}, headers=headers
        ).status_code
        == 403
    )
    assert not conn.scalar(text("SELECT count(*) FROM users"))
    assert c.post(path, json=data, headers=headers).status_code == 201
