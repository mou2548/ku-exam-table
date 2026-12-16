import re
import time as clock
from datetime import date, time
from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, Path, Query, Response
from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_serializer,
    field_validator,
    model_validator,
)
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.api.deps import get_session
from app.api.text import has_control_characters, has_visible_text
from app.config import Settings, get_settings
from app.core.tokens import verify
from app.db.models import OwnExam

router = APIRouter(prefix="/api")

MAX_OWN_EXAMS = 200
TIME_PATTERN = re.compile(r"\d{2}:\d{2}(:\d{2})?")
TERM_PATTERN = r"^\d{4}/\d$"
ID_PATTERN = r"^[A-Za-z0-9-]{8,64}$"
SECTION_PATTERN = r"^\d{1,4}$"
MAX_SECTIONS = 4


class OwnExamBody(BaseModel):
    term: str = Field(pattern=TERM_PATTERN)
    exam_type: str = Field(pattern=r"^(midterm|final)$")
    title: str = Field(min_length=1, max_length=80)
    code: str = Field(default="", max_length=20)
    exam_date: date
    start_time: time
    end_time: time
    room: str = Field(default="", max_length=40)
    note: str = Field(default="", max_length=200)
    course_id: str | None = Field(default=None, pattern=r"^\d{8}$")
    course_suffix: str | None = Field(default=None, min_length=1, max_length=4)
    sections: list[Annotated[str, Field(pattern=SECTION_PATTERN)]] = Field(
        default_factory=list, max_length=MAX_SECTIONS
    )
    part: str | None = Field(default=None, pattern=r"^(lect|lab)$")

    @field_validator("title")
    @classmethod
    def title_is_visible(cls, value):
        if not has_visible_text(value):
            raise ValueError("the title needs visible text")
        return value

    @field_validator("title", "code", "room", "note")
    @classmethod
    def has_no_control_characters(cls, value):
        if has_control_characters(value):
            raise ValueError("text cannot contain control characters")
        return value

    @field_validator("start_time", "end_time", mode="before")
    @classmethod
    def is_a_time_without_a_zone(cls, value):
        is_clock_text = isinstance(value, str) and TIME_PATTERN.fullmatch(value)
        if not is_clock_text and not isinstance(value, time):
            raise ValueError("times look like HH:MM")
        return value

    @field_validator("start_time", "end_time")
    @classmethod
    def drop_seconds(cls, value):
        return value.replace(second=0, microsecond=0)

    @model_validator(mode="after")
    def check_times_and_course(self):
        if self.end_time <= self.start_time:
            raise ValueError("an exam must end after it starts")
        if self.course_suffix is not None and self.course_id is None:
            raise ValueError("a suffix needs a course id")
        if self.sections and self.course_id is None:
            raise ValueError("sections need a course id")
        if self.part is not None and self.course_id is None:
            raise ValueError("a part needs a course id")
        self.sections = sorted(set(self.sections), key=int)
        return self


class OwnExamItem(OwnExamBody):
    model_config = ConfigDict(from_attributes=True)

    id: str

    @field_serializer("start_time", "end_time")
    def clock_time(self, value):
        return value.strftime("%H:%M")


class OwnExamList(BaseModel):
    exams: list[OwnExamItem]


def current_owner(
    settings: Annotated[Settings, Depends(get_settings)],
    authorization: Annotated[str | None, Header()] = None,
):
    if not settings.own_exams_ready:
        raise HTTPException(status_code=503, detail="login_disabled")
    scheme, _, token = (authorization or "").partition(" ")
    owner = None
    if scheme.lower() == "bearer":
        owner = verify(token, settings.token_secret.get_secret_value(), clock.time())
    if owner is None:
        raise HTTPException(status_code=401, detail="invalid_token")
    return owner


Owner = Annotated[str, Depends(current_owner)]
DbSession = Annotated[Session, Depends(get_session)]


@router.get("/own", response_model=OwnExamList)
def list_own(owner: Owner, session: DbSession):
    rows = session.scalars(
        select(OwnExam)
        .where(OwnExam.owner == owner)
        .order_by(OwnExam.exam_date, OwnExam.start_time, OwnExam.id)
    ).all()
    return OwnExamList(exams=[OwnExamItem.model_validate(row) for row in rows])


@router.put("/own/{exam_id}", response_model=OwnExamItem)
def save_own(
    exam_id: Annotated[str, Path(pattern=ID_PATTERN)],
    body: OwnExamBody,
    owner: Owner,
    session: DbSession,
):
    stored = session.get(OwnExam, (owner, exam_id))
    if stored is None:
        count = session.scalar(
            select(func.count()).where(OwnExam.owner == owner).select_from(OwnExam)
        )
        if count >= MAX_OWN_EXAMS:
            raise HTTPException(status_code=422, detail="too_many")
        stored = OwnExam(owner=owner, id=exam_id)
        session.add(stored)
    for name, value in body.model_dump().items():
        setattr(stored, name, value)
    session.commit()
    session.refresh(stored)
    return OwnExamItem.model_validate(stored)


@router.delete("/own/{exam_id}", status_code=204)
def delete_own(
    exam_id: Annotated[str, Path(pattern=ID_PATTERN)],
    owner: Owner,
    session: DbSession,
):
    session.execute(delete(OwnExam).where(OwnExam.owner == owner, OwnExam.id == exam_id))
    session.commit()
    return Response(status_code=204)


@router.delete("/own", status_code=204)
def delete_own_term(
    term: Annotated[str, Query(pattern=TERM_PATTERN)],
    owner: Owner,
    session: DbSession,
):
    session.execute(delete(OwnExam).where(OwnExam.owner == owner, OwnExam.term == term))
    session.commit()
    return Response(status_code=204)
