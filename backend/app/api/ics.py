import unicodedata
from datetime import UTC, date, datetime, time

from fastapi import APIRouter, Response
from pydantic import BaseModel, Field, field_validator, model_validator

from app.core.ics import Event, build_calendar

router = APIRouter(prefix="/api")

MAX_EVENTS = 200


def has_visible_text(value: str) -> bool:
    return any(
        not char.isspace() and not unicodedata.category(char).startswith("C") for char in value
    )


class IcsEvent(BaseModel):
    key: str = Field(min_length=1, max_length=200)
    summary: str = Field(min_length=1, max_length=200)
    exam_date: date
    start_time: time
    end_time: time
    location: str = Field(default="", max_length=200)
    description: str = Field(default="", max_length=1000)

    @field_validator("summary")
    @classmethod
    def summary_is_visible(cls, value):
        if not has_visible_text(value):
            raise ValueError("the summary needs visible text")
        return value

    @field_validator("start_time", "end_time")
    @classmethod
    def has_no_zone(cls, value):
        if value.tzinfo is not None:
            raise ValueError("times are Bangkok time and take no offset")
        return value

    @model_validator(mode="after")
    def ends_after_start(self):
        if self.end_time <= self.start_time:
            raise ValueError("an event must end after it starts")
        return self


class IcsRequest(BaseModel):
    name: str = Field(default="Exam schedule", min_length=1, max_length=100)
    events: list[IcsEvent] = Field(min_length=1, max_length=MAX_EVENTS)

    @field_validator("name")
    @classmethod
    def name_is_visible(cls, value):
        if not has_visible_text(value):
            raise ValueError("the calendar name needs visible text")
        return value

    @model_validator(mode="after")
    def keys_are_unique(self):
        keys = [event.key for event in self.events]
        if len(set(keys)) != len(keys):
            raise ValueError("two events share the same key")
        return self


@router.post("/ics")
def ics(body: IcsRequest):
    events = [
        Event(
            key=item.key,
            summary=item.summary,
            day=item.exam_date,
            start=item.start_time,
            end=item.end_time,
            location=item.location,
            description=item.description,
        )
        for item in body.events
    ]
    calendar = build_calendar(events, datetime.now(UTC), body.name)
    return Response(
        content=calendar,
        media_type="text/calendar",
        headers={"Content-Disposition": 'attachment; filename="exam-schedule.ics"'},
    )
