import asyncio
import logging

import httpx
from fastapi import HTTPException
from pydantic import BaseModel, Field, SecretStr

from app.myku.client import MyKUAuthError, MyKUError, MyKUServerError, fetch_class_schedule
from app.myku.login import login
from app.myku.models import MyKUPayloadError

logger = logging.getLogger(__name__)

MYKU_ATTEMPTS = 3
RETRY_DELAY_SECONDS = 0.5


class Credentials(BaseModel):
    username: str = Field(min_length=1, max_length=64)
    password: SecretStr = Field(min_length=1, max_length=128)


def reason(error):
    if isinstance(error, (MyKUError, MyKUPayloadError)):
        return f"{type(error).__name__}: {error}"
    return type(error).__name__


async def with_retries(step, call):
    for attempt in range(1, MYKU_ATTEMPTS + 1):
        try:
            return await call()
        except MyKUServerError as error:
            if attempt == MYKU_ATTEMPTS:
                raise
            logger.warning(
                "MyKU %s attempt %d of %d failed: %s", step, attempt, MYKU_ATTEMPTS, reason(error)
            )
            await asyncio.sleep(RETRY_DELAY_SECONDS)


async def load_student(client, settings, credentials):
    if not settings.login_enabled:
        raise HTTPException(status_code=503, detail="login_disabled")
    try:
        session = await with_retries(
            "login",
            lambda: login(
                client,
                credentials.username,
                credentials.password,
                settings.myku_app_key,
                settings.myku_public_key,
                settings.myku_login_url,
            ),
        )
    except MyKUAuthError:
        raise HTTPException(status_code=401, detail="invalid_credentials")
    except (MyKUError, ValueError, httpx.HTTPError) as error:
        logger.warning("MyKU login failed: %s", reason(error))
        raise HTTPException(status_code=502, detail="myku_unavailable")
    try:
        entries = await with_retries(
            "class fetch",
            lambda: fetch_class_schedule(
                client,
                session.access_token,
                settings.myku_app_key,
                session.internal_student_id,
                settings.academic_year,
                settings.semester,
            ),
        )
    except (MyKUError, ValueError, httpx.HTTPError) as error:
        logger.warning("MyKU class fetch failed: %s", reason(error))
        raise HTTPException(status_code=502, detail="myku_unavailable")
    return session, entries
