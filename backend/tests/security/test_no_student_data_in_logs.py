import logging

import httpx
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.deps import get_http_client, get_session
from app.config import Settings, get_settings
from app.core.tokens import owner_code
from app.db.base import Base
from app.main import app

USERNAME = "b6810200000"
PASSWORD = "correct horse battery staple"
STUDENT_CODE = "6810200000"
TOKEN_SECRET = "security-test-token-secret"
PEPPER = "security-test-owner-pepper"

PUBLIC_PEM = (
    rsa.generate_private_key(public_exponent=65537, key_size=2048)
    .public_key()
    .public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo)
    .decode()
)

LOGIN = {
    "code": "success",
    "accesstoken": "access-token-value",
    "renewtoken": "renew-token-value",
    "user": {
        "idCode": STUDENT_CODE,
        "student": {"stdId": "123456", "stdCode": STUDENT_CODE, "campusCode": "B"},
    },
}
SCHEDULE = {"code": "success", "results": [{"course": []}]}
OWN_EXAM = {
    "term": "2569/2",
    "exam_type": "final",
    "title": "Statistics",
    "exam_date": "2026-12-14",
    "start_time": "09:00",
    "end_time": "11:00",
}


@pytest.fixture
def client():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)

    def handler(request):
        return httpx.Response(200, json=LOGIN if request.url.path == "/login" else SCHEDULE)

    def session_for_request():
        with Session(engine) as session:
            yield session

    settings = Settings(
        login_enabled=True,
        myku_app_key=SecretStr("test-app-key-value"),
        myku_public_key=PUBLIC_PEM,
        myku_login_url="https://myku.test/login",
        academic_year=2569,
        semester=2,
        token_secret=SecretStr(TOKEN_SECRET),
        owner_pepper=SecretStr(PEPPER),
    )
    http_client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_http_client] = lambda: http_client
    app.dependency_overrides[get_session] = session_for_request
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_secrets_codes_and_tokens_stay_out_of_the_logs(client, caplog):
    caplog.set_level(logging.DEBUG)
    login = client.post("/api/exams", json={"username": USERNAME, "password": PASSWORD})
    token = login.json()["token"]
    headers = {"Authorization": f"Bearer {token}"}
    saved = client.put("/api/own/exam-0001", json=OWN_EXAM, headers=headers)
    listed = client.get("/api/own", headers=headers)
    refused = client.put("/api/own/exam-0001", json=OWN_EXAM, headers={"Authorization": "Bearer x"})
    assert (login.status_code, saved.status_code, listed.status_code) == (200, 200, 200)
    assert refused.status_code == 401
    owner = owner_code(STUDENT_CODE, PEPPER)
    logged = caplog.text + "".join(str(record.args) for record in caplog.records)
    for secret in (
        STUDENT_CODE,
        USERNAME,
        PASSWORD,
        PEPPER,
        TOKEN_SECRET,
        token,
        token.split(".")[1],
        owner,
        "access-token-value",
        "renew-token-value",
    ):
        assert secret not in logged


def test_no_own_exam_response_echoes_the_owner_code_or_the_token(client):
    login = client.post("/api/exams", json={"username": USERNAME, "password": PASSWORD})
    token = login.json()["token"]
    headers = {"Authorization": f"Bearer {token}"}
    owner = owner_code(STUDENT_CODE, PEPPER)
    responses = [
        client.put("/api/own/exam-0001", json=OWN_EXAM, headers=headers),
        client.get("/api/own", headers=headers),
        client.delete("/api/own/exam-0001", headers=headers),
        client.delete("/api/own", params={"term": "2569/2"}, headers=headers),
        client.get("/api/own", headers={"Authorization": "Bearer x"}),
    ]
    for response in responses:
        assert owner not in response.text
        assert token not in response.text
        assert PEPPER not in response.text
        assert TOKEN_SECRET not in response.text
        assert owner not in str(response.headers)
    assert owner not in login.text
    assert STUDENT_CODE in login.text
