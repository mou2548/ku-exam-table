import logging
from typing import Annotated

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field, SecretStr

from app.config import Settings, get_settings
from app.myku.client import MyKUAuthError, MyKUError, fetch_class_schedule
from app.myku.login import login
from app.myku.models import MyKUPayloadError

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api")


class ClassesRequest(BaseModel):
    username: str = Field(min_length=1)
    password: SecretStr = Field(min_length=1)


class ClassItem(BaseModel):
    course_id: str
    course_suffix: str | None
    section_code: str
    section_type: str
    day: str
    time_from: str
    time_to: str
    room: str | None
    name_en: str | None
    name_th: str | None
    teacher: str | None


class ClassesResponse(BaseModel):
    student_code: str
    campus_code: str | None
    term: str
    classes: list[ClassItem]


def get_http_client(request: Request):
    return request.app.state.http_client


@router.post("/classes", response_model=ClassesResponse)
async def classes(
    body: ClassesRequest,
    settings: Annotated[Settings, Depends(get_settings)],
    client: Annotated[httpx.AsyncClient, Depends(get_http_client)],
):
    if not settings.login_enabled:
        raise HTTPException(status_code=503, detail="login_disabled")
    try:
        session = await login(
            client,
            body.username,
            body.password,
            settings.myku_app_key,
            settings.myku_public_key,
            settings.myku_login_url,
        )
    except MyKUAuthError:
        raise HTTPException(status_code=401, detail="invalid_credentials")
    except (MyKUError, MyKUPayloadError, httpx.HTTPError) as error:
        logger.warning("MyKU login failed: %s", type(error).__name__)
        raise HTTPException(status_code=502, detail="myku_unavailable")
    try:
        entries = await fetch_class_schedule(
            client,
            session.access_token,
            settings.myku_app_key,
            session.internal_student_id,
            settings.academic_year,
            settings.semester,
        )
        items = [
            ClassItem(
                course_id=entry.course_id,
                course_suffix=entry.course_suffix,
                section_code=entry.section_code,
                section_type=entry.section_type_en,
                day=entry.day,
                time_from=entry.time_from,
                time_to=entry.time_to,
                room=entry.room_name_en,
                name_en=entry.subject_name_en,
                name_th=entry.subject_name_th,
                teacher=entry.teacher_name,
            )
            for entry in entries
        ]
    except (MyKUError, MyKUPayloadError, httpx.HTTPError) as error:
        logger.warning("MyKU class fetch failed: %s", type(error).__name__)
        raise HTTPException(status_code=502, detail="myku_unavailable")
    return ClassesResponse(
        student_code=session.student_code,
        campus_code=session.campus_code,
        term=f"{settings.academic_year}/{settings.semester}",
        classes=items,
    )
