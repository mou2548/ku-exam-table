import base64

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding
from pydantic import BaseModel, SecretStr

from app.myku.client import BASE_URL, REQUEST_TIMEOUT_SECONDS, MyKUAuthError, MyKUError
from app.myku.models import MyKUPayloadError

DEFAULT_LOGIN_URL = f"{BASE_URL}/v2/user-login/login"
REJECTED_STATUSES = (400, 401, 403)


class LoginResult(BaseModel):
    access_token: SecretStr
    student_code: str
    internal_student_id: str
    campus_code: str | None = None


def encrypt_field(text, public_key_pem):
    public_key = serialization.load_pem_public_key(public_key_pem.encode())
    encrypted = public_key.encrypt(
        text.encode("utf8"),
        padding.OAEP(
            mgf=padding.MGF1(algorithm=hashes.SHA1()),
            algorithm=hashes.SHA1(),
            label=None,
        ),
    )
    return base64.b64encode(encrypted).decode()


def parse_login_response(payload):
    if not isinstance(payload, dict):
        raise MyKUPayloadError("login response is not an object")
    if payload.get("code") not in (None, "success"):
        raise MyKUAuthError("MyKU rejected the login")
    user = payload.get("user") or {}
    if not isinstance(user, dict):
        raise MyKUPayloadError("login response has an unexpected user shape")
    student = user.get("student") or {}
    if not isinstance(student, dict):
        raise MyKUPayloadError("login response has an unexpected student shape")
    access_token = payload.get("accesstoken")
    student_code = student.get("stdCode") or user.get("idCode")
    internal_id = student.get("stdId")
    if not (access_token and student_code and internal_id):
        names = ", ".join(sorted(payload.keys()))
        raise MyKUPayloadError(f"login response is missing fields, top-level keys: {names}")
    return LoginResult(
        access_token=access_token,
        student_code=str(student_code),
        internal_student_id=str(internal_id),
        campus_code=student.get("campusCode"),
    )


async def login(client, username, password, app_key, public_key_pem, login_url=DEFAULT_LOGIN_URL):
    response = await client.post(
        login_url,
        json={
            "username": encrypt_field(username, public_key_pem),
            "password": encrypt_field(password.get_secret_value(), public_key_pem),
        },
        headers={
            "app-key": app_key.get_secret_value(),
            "Content-Type": "application/json",
            "Origin": "https://my.ku.th",
            "Referer": "https://my.ku.th/",
        },
        timeout=REQUEST_TIMEOUT_SECONDS,
    )
    if response.status_code in REJECTED_STATUSES:
        raise MyKUAuthError("MyKU rejected the login")
    if response.status_code != 200:
        raise MyKUError(f"MyKU returned status {response.status_code}")
    return parse_login_response(response.json())
