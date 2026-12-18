from sqlalchemy import text


def test_dashboard(live):
    c, conn = live
    path = "/api/admin/metrics"
    for url in [path, "/admin", "/admin/", "/admin/index.html"]:
        assert c.get(url).status_code == 401
    c.post(
        "/api/auth/register",
        json={"email": "staff@example.com", "password": "A1!synthetic password"},
    )
    for url in [path, "/admin/", "/admin/index.html"]:
        assert c.get(url).status_code == 403
    conn.execute(text("UPDATE users SET is_admin=true"))
    assert c.get(path).status_code == 403
    conn.execute(text("UPDATE users SET verified=true"))
    conn.execute(
        text("""INSERT INTO ai_events(id,user_id,provider,model,prompt,status,latency_ms,tokens)
    SELECT gen_random_uuid(),id,'groq','sample','v1','failed',123,42 FROM users""")
    )
    conn.execute(
        text(
            """INSERT INTO app_events(user_id,kind) SELECT id,k FROM users CROSS JOIN unnest(array['upload','generation','export']) k"""
        )
    )
    r = c.get(path)
    assert r.status_code == 200 and "staff@" not in r.text
    data = r.json()
    assert data["errors"] == 3 and data["mean_ms"] is not None
    assert all(
        data[k] == 1
        for k in ("registrations", "active", "uploads", "generations", "exports")
    )
    assert data["daily"][0]["uploads"] == 1
    assert data["providers"] == [
        {
            "provider": "groq",
            "model": "sample",
            "attempts": 1,
            "failed": 1,
            "tokens": 42,
            "latency_ms": 123,
        }
    ]
    assert (
        conn.scalar(text("SELECT count(*) FROM app_events WHERE kind='admin_view'"))
        == 1
    )
    conn.execute(text("UPDATE users SET is_admin=false"))
    assert c.get(path).status_code == 403
