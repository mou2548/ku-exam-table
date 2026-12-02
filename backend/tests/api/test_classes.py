import httpx
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.api.classes import get_http_client
from app.config import Settings, get_settings
from app.main import app

USERNAME = "b6300000000"
PASSWORD = "correct horse battery staple"

PUBLIC_PEM = (
    rsa.generate_private_key(public_exponent=65537, key_size=2048)
    .public_key()
    .public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo)
    .decode()
)

LOGIN_PAYLOAD = {
    "code": "success",
    "accesstoken": "access-token-value",
    "renewtoken": "renew-token-value",
    "user": {
        "idCode": "6300000000",
        "student": {"stdId": "123456", "stdCode": "6300000000", "campusCode": "B"},
    },
}

SCHEDULE_PAYLOAD = {
    "code": "success",
    "results": [
        {
            "course": [
                {
                    "day_w": "MON ",
                    "room_name_en": "LH4-506",
                    "section_code": "1",
                    "section_type_en": "Lecture",
                    "subject_code": "01355304-67",
                    "subject_name_en": "English for Travel",
                    "time_from": "9:00",
                    "time_to": "12:00",
                }
            ]
        }
    ],
}


def make_settings(login_enabled=True):
    return Settings(
        login_enabled=login_enabled,
        myku_app_key=SecretStr("test-app-key-value"),
        myku_public_key=PUBLIC_PEM,
        myku_login_url="https://myku.test/login",
        academic_year=2569,
        semester=2,
        token_secret=SecretStr("test-token-secret"),
        owner_pepper=SecretStr("test-owner-pepper"),
    )


def make_client(login_response, schedule_response=None):
    def handler(request):
        if request.url.path == "/login":
            return login_response
        return schedule_response

    return TestClient(app), httpx.AsyncClient(transport=httpx.MockTransport(handler))


@pytest.fixture
def api():
    def build(login_response, schedule_response=None, login_enabled=True):
        client, http_client = make_client(login_response, schedule_response)
        app.dependency_overrides[get_settings] = lambda: make_settings(login_enabled)
        app.dependency_overrides[get_http_client] = lambda: http_client
        return client

    yield build
    app.dependency_overrides.clear()


def post(client, **body):
    return client.post("/api/classes", json={"username": USERNAME, "password": PASSWORD, **body})


def test_returns_the_class_schedule(api):
    client = api(
        httpx.Response(200, json=LOGIN_PAYLOAD), httpx.Response(200, json=SCHEDULE_PAYLOAD)
    )
    response = post(client)
    assert response.status_code == 200
    body = response.json()
    assert body["student_code"] == "6300000000"
    assert body["term"] == "2569/2"
    assert body["classes"][0]["course_id"] == "01355304"
    assert body["classes"][0]["course_suffix"] == "67"
    assert body["classes"][0]["room"] == "LH4-506"


def test_response_never_contains_tokens_or_password(api):
    client = api(
        httpx.Response(200, json=LOGIN_PAYLOAD), httpx.Response(200, json=SCHEDULE_PAYLOAD)
    )
    text = post(client).text
    for secret in ("access-token-value", "renew-token-value", PASSWORD):
        assert secret not in text


def test_wrong_password_is_401(api):
    client = api(httpx.Response(401, json={"message": "bad"}))
    response = post(client)
    assert response.status_code == 401
    assert response.json() == {"detail": "invalid_credentials"}


def test_myku_down_is_502(api):
    client = api(httpx.Response(500, text="boom"))
    assert post(client).status_code == 502


def test_schedule_failure_is_502(api):
    client = api(httpx.Response(200, json=LOGIN_PAYLOAD), httpx.Response(500, text="boom"))
    assert post(client).status_code == 502


def test_kill_switch_is_503_without_calling_myku(api):
    client = api(httpx.Response(500), login_enabled=False)
    response = post(client)
    assert response.status_code == 503
    assert response.json() == {"detail": "login_disabled"}


def test_validation_errors_do_not_echo_the_input(api):
    client = api(httpx.Response(200, json=LOGIN_PAYLOAD))
    response = client.post("/api/classes", json={"username": USERNAME, "password": [PASSWORD]})
    assert response.status_code == 422
    assert PASSWORD not in response.text
    assert USERNAME not in response.text


def test_empty_password_is_rejected(api):
    client = api(httpx.Response(200, json=LOGIN_PAYLOAD))
    assert post(client, password="").status_code == 422
