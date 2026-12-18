import pytest
from fastapi import HTTPException

from app.routes.auth import check_password


@pytest.mark.parametrize(
    "bad", ["Aa1!", "lower123!", "UPPER123!", "NoDigits!", "NoSymbol1"]
)
def test_password(bad):
    with pytest.raises(HTTPException):
        check_password(bad)
    check_password("Abcde1!z")


def test_no_mail(live):
    c, _ = live
    for route in ("recover", "confirm", "verify"):
        assert c.post("/api/account/" + route, json={}).status_code == 404
