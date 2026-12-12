import time as clock
from datetime import date, datetime, time
from typing import Annotated

import httpx
from fastapi import APIRouter, Depends, HTTPException
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.deps import get_http_client, get_session
from app.api.student import Credentials, load_student
from app.config import Settings, get_settings
from app.core.matching import match_exams
from app.core.tokens import issue, owner_code
from app.db.queries import latest_ids, published_documents, rows_of_documents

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


def class_item(entry):
    return ClassItem(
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


CAMPUS_NAMES = {"B": "bangkhen"}
EXAM_TYPES = ("midterm", "final")


class CourseItem(BaseModel):
    course_id: str
    course_suffix: str | None
    name_en: str | None
    name_th: str | None


class ExamItem(CourseItem):
    exam_type: str
    section_code: str
    section_type: str
    exam_date: date
    start_time: time
    end_time: time
    room: str | None
    building: str | None
    dept_run: bool
    online_in_room: bool
    contact_instructor: bool
    check_again: bool
    document_id: int


class MissingItem(CourseItem):
    exam_type: str
    needs_check: bool
    document_id: int


class DocumentItem(BaseModel):
    id: int
    exam_type: str
    publisher: str
    version_label: str | None
    is_latest: bool
    fetched_at: datetime


class ExamsResponse(BaseModel):
    student_code: str
    term: str
    exams: list[ExamItem]
    missing: list[MissingItem]
    documents: list[DocumentItem]
    classes: list[ClassItem]
    token: str


def course_fields(entry):
    return {
        "course_id": entry.course_id,
        "course_suffix": entry.course_suffix,
        "name_en": entry.subject_name_en,
        "name_th": entry.subject_name_th,
    }


def build_exams(session: Session, entries, student_code, term, campus_code):
    campus = CAMPUS_NAMES.get(campus_code)
    documents = published_documents(session, term, campus, EXAM_TYPES) if campus else []
    rows_by_document = {document.id: [] for document in documents}
    for row in rows_of_documents(session, list(rows_by_document)):
        rows_by_document[row.document_id].append(row)
    exams = []
    missing = []
    ordered = sorted(documents, key=lambda document: EXAM_TYPES.index(document.exam_type))
    for document in ordered:
        result = match_exams(entries, student_code, rows_by_document[document.id])
        for match in result.found:
            exams.append(
                ExamItem(
                    **course_fields(match.entry),
                    exam_type=document.exam_type,
                    section_code=match.entry.section_code,
                    section_type=match.entry.section_type_en,
                    exam_date=match.row.exam_date,
                    start_time=match.row.start_time,
                    end_time=match.row.end_time,
                    room=match.row.room,
                    building=match.row.building,
                    dept_run=match.row.dept_run,
                    online_in_room=match.row.online_in_room,
                    contact_instructor=match.row.contact_instructor,
                    check_again=match.check_again,
                    document_id=document.id,
                )
            )
        for entry in result.missing:
            needs_check = (entry.course_id, entry.course_suffix) in result.unsure
            missing.append(
                MissingItem(
                    **course_fields(entry),
                    exam_type=document.exam_type,
                    needs_check=needs_check,
                    document_id=document.id,
                )
            )
    return exams, missing, documents


@router.post("/exams", response_model=ExamsResponse)
async def exams(
    body: Credentials,
    settings: Annotated[Settings, Depends(get_settings)],
    client: Annotated[httpx.AsyncClient, Depends(get_http_client)],
    session: Annotated[Session, Depends(get_session)],
):
    if not settings.own_exams_ready:
        raise HTTPException(status_code=503, detail="login_disabled")
    student, entries = await load_student(client, settings, body)
    term = settings.term
    found, missing, documents = await run_in_threadpool(
        build_exams, session, entries, student.student_code, term, student.campus_code
    )
    newest = latest_ids(documents)
    owner = owner_code(student.student_code, settings.owner_pepper.get_secret_value())
    return ExamsResponse(
        student_code=student.student_code,
        term=term,
        exams=found,
        missing=missing,
        classes=[class_item(entry) for entry in entries],
        token=issue(owner, settings.token_secret.get_secret_value(), clock.time()),
        documents=[
            DocumentItem(
                id=document.id,
                exam_type=document.exam_type,
                publisher=document.publisher,
                version_label=document.version_label,
                is_latest=document.id in newest,
                fetched_at=document.fetched_at,
            )
            for document in documents
        ],
    )
