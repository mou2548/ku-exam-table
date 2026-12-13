import asyncio
import base64
import json

import httpx
import pytest
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from pydantic import SecretStr

from app.myku.client import MyKUAuthError, MyKUError
from app.myku.login import encrypt_field, login, parse_login_response
from app.myku.models import MyKUPayloadError

USERNAME = "b6300000000"
PASSWORD = "correct horse battery staple"
APP_KEY = "test-app-key-value"

PRIVATE_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
PUBLIC_PEM = (
    PRIVATE_KEY.public_key()
    .public_bytes(
        serialization.Encoding.PEM,
        serialization.PublicFormat.SubjectPublicKeyInfo,
    )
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


def decrypt(value):
    return PRIVATE_KEY.decrypt(
        base64.b64decode(value),
        padding.OAEP(
            mgf=padding.MGF1(algorithm=hashes.SHA1()),
            algorithm=hashes.SHA1(),
            label=None,
        ),
    ).decode()


def run_login(handler):
    async def go():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            return await login(
                client, USERNAME, SecretStr(PASSWORD), SecretStr(APP_KEY), PUBLIC_PEM
            )

    return asyncio.run(go())


def test_encrypted_field_decrypts_back():
    assert decrypt(encrypt_field(PASSWORD, PUBLIC_PEM)) == PASSWORD


def test_request_sends_only_encrypted_credentials():
    seen = {}

    def handler(request):
        seen["body"] = request.content.decode()
        seen["headers"] = request.headers
        return httpx.Response(200, json=LOGIN_PAYLOAD)

    result = run_login(handler)
    body = json.loads(seen["body"])
    assert PASSWORD not in seen["body"]
    assert USERNAME not in seen["body"]
    assert decrypt(body["username"]) == USERNAME
    assert decrypt(body["password"]) == PASSWORD
    assert seen["headers"]["app-key"] == APP_KEY
    assert result.student_code == "6300000000"
    assert result.internal_student_id == "123456"
    assert result.access_token.get_secret_value() == "access-token-value"


def test_result_does_not_print_tokens():
    result = parse_login_response(LOGIN_PAYLOAD)
    assert "access-token-value" not in repr(result)
    assert "renew-token-value" not in str(result)


@pytest.mark.parametrize("status", [400, 401, 403])
def test_rejected_login_raises_auth_error(status):
    with pytest.raises(MyKUAuthError) as caught:
        run_login(lambda request: httpx.Response(status, json={"message": PASSWORD}))
    assert PASSWORD not in str(caught.value)


def test_failure_code_in_a_200_is_an_auth_error():
    with pytest.raises(MyKUAuthError):
        run_login(lambda request: httpx.Response(200, json={"code": "error"}))


def test_server_error_never_contains_the_password():
    with pytest.raises(MyKUError) as caught:
        run_login(lambda request: httpx.Response(500, text=f"boom {PASSWORD}"))
    assert PASSWORD not in str(caught.value)


def test_ldap_error_is_a_wrong_password():
    body = {"code": "ldap_error", "message": "invalid credentials", "user": None}
    with pytest.raises(MyKUAuthError):
        run_login(lambda request: httpx.Response(500, json=body))


def test_other_server_errors_stay_unavailable():
    with pytest.raises(MyKUError) as caught:
        run_login(lambda request: httpx.Response(500, json={"code": "db_down"}))
    assert not isinstance(caught.value, MyKUAuthError)


def test_server_error_reports_the_body_keys_and_code_but_not_the_values():
    body = {"code": "wrong-password", "message": f"no match for {USERNAME}", "echo": PASSWORD}
    with pytest.raises(MyKUError) as caught:
        run_login(lambda request: httpx.Response(500, json=body))
    text = str(caught.value)
    assert "status 500" in text
    assert "keys code, echo, message" in text
    assert "code wrong-password" in text
    assert PASSWORD not in text
    assert USERNAME not in text


def test_server_error_hides_a_code_that_could_carry_data():
    with pytest.raises(MyKUError) as caught:
        run_login(lambda request: httpx.Response(500, json={"code": f"bad login {PASSWORD}", PASSWORD: 1}))
    text = str(caught.value)
    assert "code not shown" in text
    assert PASSWORD not in text


def test_server_error_with_a_body_that_is_not_json():
    with pytest.raises(MyKUError) as caught:
        run_login(lambda request: httpx.Response(500, text="<html>error</html>"))
    assert "not JSON" in str(caught.value)


def test_missing_fields_report_only_key_names():
    payload = {"code": "success", "accesstoken": "secret-token-value", "other": 1}
    with pytest.raises(MyKUPayloadError) as caught:
        parse_login_response(payload)
    assert "secret-token-value" not in str(caught.value)
    assert "accesstoken" in str(caught.value)


@pytest.mark.parametrize(
    "payload",
    [
        {"accesstoken": "a", "user": "text"},
        {"accesstoken": "a", "user": {"student": ["list"]}},
    ],
)
def test_an_odd_user_shape_is_a_payload_error(payload):
    with pytest.raises(MyKUPayloadError):
        parse_login_response(payload)
