from typing import Annotated

import httpx
from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.api.deps import get_http_client
from app.api.student import Credentials, load_student
from app.config import Settings, get_settings

router = APIRouter(prefix="/api")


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


@router.post("/classes", response_model=ClassesResponse)
async def classes(
    body: Credentials,
    settings: Annotated[Settings, Depends(get_settings)],
    client: Annotated[httpx.AsyncClient, Depends(get_http_client)],
):
    session, entries = await load_student(client, settings, body)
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
    return ClassesResponse(
        student_code=session.student_code,
        campus_code=session.campus_code,
        term=f"{settings.academic_year}/{settings.semester}",
        classes=items,
    )
