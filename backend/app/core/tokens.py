import base64
import hashlib
import hmac
import json
import re

SESSION_SECONDS = 1800
VERSION = "v1"
OWNER_PATTERN = re.compile(r"[0-9a-f]{64}")


def owner_code(student_code, pepper):
    return hmac.new(pepper.encode(), student_code.encode(), hashlib.sha256).hexdigest()


def encode(data):
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def decode(text):
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def sign(signed_part, secret):
    return encode(hmac.new(secret.encode(), signed_part.encode(), hashlib.sha256).digest())


def issue(owner, secret, now):
    payload = {"o": owner, "exp": int(now) + SESSION_SECONDS}
    signed_part = f"{VERSION}.{encode(json.dumps(payload, separators=(',', ':')).encode())}"
    return f"{signed_part}.{sign(signed_part, secret)}"


def verify(token, secret, now):
    parts = token.split(".")
    if len(parts) != 3 or parts[0] != VERSION:
        return None
    signed_part = ".".join(parts[:2])
    if not hmac.compare_digest(parts[2].encode(), sign(signed_part, secret).encode()):
        return None
    try:
        payload = json.loads(decode(parts[1]))
        owner = payload["o"]
        expires = payload["exp"]
    except (ValueError, KeyError, TypeError):
        return None
    if not isinstance(owner, str) or not OWNER_PATTERN.fullmatch(owner):
        return None
    if isinstance(expires, bool) or not isinstance(expires, int) or now >= expires:
        return None
    return owner
