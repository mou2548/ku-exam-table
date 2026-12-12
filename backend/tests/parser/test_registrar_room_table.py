import json
from dataclasses import asdict
from pathlib import Path

import pytest

from app.ingest.parser.registrar import parse_registrar_pdf

FIXTURES = Path(__file__).parent.parent / "fixtures"


@pytest.fixture(scope="module")
def midterm_result():
    return parse_registrar_pdf(FIXTURES / "registrar-2569-1-midterm.pdf")


def as_json_row(row, keys):
    data = asdict(row)
    data["exam_date"] = row.exam_date.isoformat()
    data["start_time"] = row.start_time.strftime("%H:%M")
    data["end_time"] = row.end_time.strftime("%H:%M")
    return {key: data[key] for key in keys}


def test_page_5_matches_expected_rows(midterm_result):
    expected = json.loads((FIXTURES / "registrar-2569-1-midterm.expected.json").read_text())
    expected_rows = expected["rows"]
    keys = expected_rows[0].keys()
    page_rows = [row for row in midterm_result.rows if row.page == 5]
    assert [as_json_row(row, keys) for row in page_rows] == expected_rows


def test_page_5_has_no_unparsed_rows(midterm_result):
    assert [row for row in midterm_result.unparsed if row.page == 5] == []


def test_course_markers_are_read(midterm_result):
    markers = {
        (row.course_id, row.part, row.dept_run, row.online_in_room)
        for row in midterm_result.rows
        if row.course_id in ("01424151", "01423113", "01401114")
    }
    assert ("01424151", None, False, True) in markers
    assert ("01423113", "lab", False, False) in markers
    assert ("01423113", "lect", False, False) in markers


def test_date_split_across_table_rows_is_joined():
    result = parse_registrar_pdf(FIXTURES / "registrar-2569-1-final.pdf")
    dates = {row.exam_date.isoformat() for row in result.rows if row.course_id == "01999031"}
    assert "2026-10-25" in dates
    assert [row for row in result.unparsed if "date" in row.reason] == []


def test_two_courses_sharing_one_merged_room(midterm_result):
    rooms = {
        (row.course_id, tuple(row.sections)): row.room
        for row in midterm_result.rows
        if row.page == 10 and row.course_id in ("01120382", "01123221")
    }
    assert rooms[("01120382", (1,))] == "LH 4 - 401"
    assert rooms[("01123221", (1,))] == "LH 4 - 401"
    assert rooms[("01123221", (2, 3, 4, 130))] == "LH 4 - 902"


def test_bracket_whose_headcount_sits_on_the_second_row():
    result = parse_registrar_pdf(FIXTURES / "registrar-2569-1-final.pdf")
    rooms = {
        (tuple(row.sections), row.id_from): row.room
        for row in result.rows
        if row.page == 12 and row.room == "LH 3 - 304" and row.sections[0] in (12, 13)
    }
    assert rooms == {
        ((12,), "6910303369"): "LH 3 - 304",
        ((13,), "6910300106"): "LH 3 - 304",
    }


def test_curriculum_default_and_override(midterm_result):
    rows = [row for row in midterm_result.rows if row.course_id == "01403231" and row.page == 15]
    by_room = {row.room: row for row in rows}
    assert by_room["LH 4 - 604"].sections == [1, 2, 220]
    assert by_room["LH 4 - 604"].course_suffix == "60"
    assert by_room["LH 4 - 606"].course_suffix == "65"


def test_room_spacing_is_normalized(midterm_result):
    rooms = {row.room for row in midterm_result.rows if row.page == 15}
    assert "LH 4 - 607" in rooms
    assert "LH 4 -607" not in rooms


def test_contact_instructor_rows(midterm_result):
    rows = [row for row in midterm_result.rows if row.contact_instructor]
    assert {(row.course_id, row.room) for row in rows} == {
        ("01355109", "LH 3 - 301"),
        ("01355109", "LH 3 - 302"),
    }
    assert all(row.sections == [] for row in rows)


def test_bracket_across_two_courses_shares_the_room():
    result = parse_registrar_pdf(FIXTURES / "registrar-2569-1-final.pdf")
    rooms = {
        (row.course_id, row.course_suffix): row.room
        for row in result.rows
        if row.page == 7 and row.course_id in ("01355231", "01355222")
    }
    assert rooms[("01355231", "63")] == "LH 3 - 403"
    assert rooms[("01355222", "68")] == "LH 3 - 403"


@pytest.mark.parametrize("name", ["registrar-2569-1-midterm", "registrar-2569-1-final"])
def test_every_room_table_row_is_parsed(name):
    result = parse_registrar_pdf(FIXTURES / f"{name}.pdf")
    assert result.unparsed == []


def test_course_suffix_is_kept(midterm_result):
    suffixes = {
        (row.course_id, row.course_suffix)
        for row in midterm_result.rows
        if row.course_id == "01355131"
    }
    assert ("01355131", "68") in suffixes
