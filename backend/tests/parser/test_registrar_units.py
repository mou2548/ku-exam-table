from datetime import date, time

import pytest

from app.ingest.parser.models import ParseResult
from app.ingest.parser.registrar import (
    THAI_MONTHS,
    Slot,
    is_contact_instructor,
    join_split_dates,
    lacks_year,
    normalize_room,
    parse_table,
    read_course,
    read_date,
    read_time,
)

DATE_CELL = f"9 {THAI_MONTHS[0]} 2569"
TIME_CELL = "09.00 - 12.00"
COURSE_CELL = "01204111"


def make_result():
    return ParseResult(rows=[], unparsed=[])


@pytest.mark.parametrize(
    "text, expected",
    [
        (f"9 {THAI_MONTHS[0]} 2569", date(2026, 1, 9)),
        (f"28 {THAI_MONTHS[1]} 2569", date(2026, 2, 28)),
        (f"15 {THAI_MONTHS[2]} 2026", date(2026, 3, 15)),
        ("15 เดือนอะไร 2569", None),
        (f"31 {THAI_MONTHS[3]} 2569", None),
        ("ไม่มีวันที่", None),
    ],
)
def test_read_date(text, expected):
    assert read_date(text) == expected


@pytest.mark.parametrize(
    "text, expected",
    [
        ("09.00 - 12.00", (time(9, 0), time(12, 0))),
        ("13:30\u201316:30", (time(13, 30), time(16, 30))),
        ("25.00 - 26.00", (None, None)),
        ("09.65 - 12.00", (None, None)),
        ("ไม่ระบุเวลา", (None, None)),
    ],
)
def test_read_time(text, expected):
    assert read_time(text) == expected


@pytest.mark.parametrize(
    "text, expected",
    [
        (f"9 {THAI_MONTHS[0]}", True),
        (f"9 {THAI_MONTHS[0]} 2569", False),
        ("9 ไม่ใช่เดือน", False),
        ("ไม่มีวันที่", False),
    ],
)
def test_lacks_year(text, expected):
    assert lacks_year(text) is expected


def test_join_split_dates_joins_following_year_row():
    rows = [
        [f"9 {THAI_MONTHS[0]}", "", "", "", "", ""],
        ["", "", "", "", "", ""],
        ["2569", "", "", "", "", ""],
    ]
    join_split_dates(rows)
    assert rows[0][0] == f"9 {THAI_MONTHS[0]} 2569"
    assert rows[2][0] == ""


def test_join_split_dates_stops_at_unrelated_non_empty_row():
    rows = [
        [f"9 {THAI_MONTHS[0]}", "", "", "", "", ""],
        ["อื่นๆ", "", "", "", "", ""],
        ["2569", "", "", "", "", ""],
    ]
    join_split_dates(rows)
    assert rows[0][0] == f"9 {THAI_MONTHS[0]}"
    assert rows[2][0] == "2569"


def test_read_course_extracts_suffix_part_and_markers():
    slot = Slot()
    read_course(slot, "01355131 - 68 (Lab) **")
    assert slot.course_id == "01355131"
    assert slot.course_suffix == "68"
    assert slot.part == "lab"
    assert slot.online_in_room is True
    assert slot.dept_run is False

    read_course(slot, "01401114 (LECT) *")
    assert slot.course_id == "01401114"
    assert slot.course_suffix is None
    assert slot.part == "lect"
    assert slot.online_in_room is False
    assert slot.dept_run is True


def test_normalize_room_and_contact_instructor():
    assert normalize_room("LH 4 -607") == "LH 4 - 607"
    assert normalize_room("LH 4-607") == "LH 4 - 607"
    assert is_contact_instructor("ติดต่อผู้สอน") is True
    assert is_contact_instructor("1, 2") is False


def test_parse_table_rejects_row_without_room():
    result = make_result()
    table = [[DATE_CELL, TIME_CELL, COURSE_CELL, "1", "30", ""]]
    parse_table(1, table, Slot(), result)
    assert result.rows == []
    assert [u.reason for u in result.unparsed] == ["row has no room"]


def test_parse_table_rejects_bracket_with_disagreeing_room():
    result = make_result()
    table = [
        [DATE_CELL, TIME_CELL, COURSE_CELL, "1", "", "LH 4 - 401"],
        ["", "", "", "2", "30", "LH 4 - 402"],
    ]
    parse_table(1, table, Slot(), result)
    assert [u.reason for u in result.unparsed] == ["row and its bracket disagree on the room"]
    assert [(r.sections, r.room) for r in result.rows] == [([2], "LH 4 - 402")]


def test_parse_table_rejects_incomplete_slot():
    result = make_result()
    table = [["", "", "", "1", "20", "LH 4 - 101"]]
    parse_table(1, table, Slot(), result)
    assert result.rows == []
    assert [u.reason for u in result.unparsed] == ["no valid date, time and course for this row"]


def test_parse_table_rejects_bad_sections_cell():
    result = make_result()
    table = [[DATE_CELL, TIME_CELL, COURSE_CELL, "5 รหัส", "20", "LH 4 - 101"]]
    parse_table(1, table, Slot(), result)
    assert result.rows == []
    assert [u.reason for u in result.unparsed] == [
        "section 5 has a restriction marker but no student IDs"
    ]


def test_parse_table_rejects_empty_sections_cell_with_headcount():
    result = make_result()
    table = [[DATE_CELL, TIME_CELL, COURSE_CELL, "", "20", "LH 4 - 101"]]
    parse_table(1, table, Slot(), result)
    assert result.rows == []
    assert [u.reason for u in result.unparsed] == ["no sections found"]


def test_parse_table_contact_instructor_and_overflow_room():
    result = make_result()
    table = [
        [DATE_CELL, TIME_CELL, COURSE_CELL, "ติดต่อผู้สอน", "40", "LH 3 - 301"],
        ["", "", "", "", "", "LH 3 - 302"],
    ]
    parse_table(1, table, Slot(), result)
    assert result.unparsed == []
    assert [(r.course_id, r.sections, r.room, r.contact_instructor) for r in result.rows] == [
        ("01204111", [], "LH 3 - 301", True),
        ("01204111", [], "LH 3 - 302", True),
    ]


def test_parse_table_rejects_pending_member_when_slot_changes():
    result = make_result()
    table = [
        [DATE_CELL, TIME_CELL, "01204111", "1", "", "LH 4 - 401"],
        ["", "", "01204112", "2", "30", "LH 4 - 401"],
    ]
    parse_table(1, table, Slot(), result)
    assert [u.reason for u in result.unparsed] == ["row has no headcount"]
    assert [(r.course_id, r.sections) for r in result.rows] == [("01204112", [2])]


def test_parse_table_rejects_leftover_pending_entry_at_end():
    result = make_result()
    table = [[DATE_CELL, TIME_CELL, COURSE_CELL, "1", "", "LH 4 - 401"]]
    parse_table(1, table, Slot(), result)
    assert result.rows == []
    assert [u.reason for u in result.unparsed] == ["row has no headcount"]


def test_parse_table_rejects_digit_bearing_row_without_headcount():
    result = make_result()
    table = [[DATE_CELL, TIME_CELL, COURSE_CELL, "", "", "LH 4 - 401"]]
    parse_table(1, table, Slot(), result)
    assert result.rows == []
    assert [u.reason for u in result.unparsed] == ["row has no headcount"]
