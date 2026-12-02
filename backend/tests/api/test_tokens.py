import base64
import json

import pytest

from app.core.tokens import SESSION_SECONDS, issue, owner_code, sign, verify

SECRET = "token-secret-for-tests"
OWNER = owner_code("6810200000", "pepper-for-tests")
NOW = 1_800_000_000


def forge(payload, secret=SECRET, version="v1"):
    body = base64.urlsafe_b64encode(json.dumps(payload).encode()).rstrip(b"=").decode()
    signed = f"{version}.{body}"
    return f"{signed}.{sign(signed, secret)}"


def test_a_token_round_trips_to_its_owner():
    assert verify(issue(OWNER, SECRET, NOW), SECRET, NOW + 10) == OWNER


def test_a_token_lasts_thirty_minutes():
    token = issue(OWNER, SECRET, NOW)
    assert SESSION_SECONDS == 1800
    assert verify(token, SECRET, NOW + SESSION_SECONDS - 1) == OWNER
    assert verify(token, SECRET, NOW + SESSION_SECONDS) is None
    assert verify(token, SECRET, NOW + SESSION_SECONDS + 5000) is None


def test_a_tampered_payload_is_rejected():
    version, _, signature = issue(OWNER, SECRET, NOW).split(".")
    other = owner_code("6810200001", "pepper-for-tests")
    payload = base64.urlsafe_b64encode(json.dumps({"o": other, "exp": NOW + 99999}).encode())
    assert verify(f"{version}.{payload.rstrip(b'=').decode()}.{signature}", SECRET, NOW) is None


def test_a_tampered_signature_is_rejected():
    token = issue(OWNER, SECRET, NOW)
    flipped = "A" if token[-1] != "A" else "B"
    assert verify(token[:-1] + flipped, SECRET, NOW) is None


def test_a_token_signed_with_another_secret_is_rejected():
    assert verify(issue(OWNER, "another-secret", NOW), SECRET, NOW) is None


def test_another_version_is_rejected():
    assert verify(forge({"o": OWNER, "exp": NOW + 60}, version="v2"), SECRET, NOW) is None


def test_a_correctly_signed_token_with_a_bad_payload_is_rejected():
    for payload in (
        {"exp": NOW + 60},
        {"o": OWNER},
        {"o": "not-a-code", "exp": NOW + 60},
        {"o": OWNER, "exp": "soon"},
        {"o": OWNER, "exp": True},
        {"o": 5, "exp": NOW + 60},
        [OWNER],
    ):
        assert verify(forge(payload), SECRET, NOW) is None


@pytest.mark.parametrize(
    "token",
    ["", "garbage", "v1.", "v1..", "v1.a.b.c", "....", "v1.%%%.%%%", "v1.ก.ข", "Bearer x"],
)
def test_garbage_is_rejected(token):
    assert verify(token, SECRET, NOW) is None


def test_the_owner_code_is_a_stable_hex_digest():
    code = owner_code("6810200000", "pepper-for-tests")
    assert code == owner_code("6810200000", "pepper-for-tests")
    assert len(code) == 64
    assert int(code, 16) >= 0
    assert "6810200000" not in code


def test_the_owner_code_differs_per_student_and_per_pepper():
    base = owner_code("6810200000", "pepper-for-tests")
    assert owner_code("6810200001", "pepper-for-tests") != base
    assert owner_code("6810200000", "other-pepper") != base
