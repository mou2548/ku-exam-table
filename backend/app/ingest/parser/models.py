from dataclasses import dataclass
from datetime import date, time


@dataclass
class ParsedRow:
    course_id: str
    course_suffix: str | None
    sections: list[int]
    id_years: list[str]
    id_from: str | None
    id_to: str | None
    exam_date: date
    start_time: time
    end_time: time
    room: str | None
    building: str | None
    part: str | None
    dept_run: bool
    online_in_room: bool
    page: int
    contact_instructor: bool = False
    problem: str | None = None


@dataclass
class UnparsedRow:
    page: int
    cells: list[str]
    reason: str


@dataclass
class ParseResult:
    rows: list[ParsedRow]
    unparsed: list[UnparsedRow]
    most_slots: int | None = None
