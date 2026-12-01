from datetime import date, time
from functools import cache
from pathlib import Path

import pytest

from app.ingest.parser.combined import parse_exam_pdf as parse_combined
from app.ingest.parser.grid import parse_date_grid as parse_grid

parse_exam_pdf = cache(parse_combined)
parse_date_grid = cache(parse_grid)

FIXTURES = Path(__file__).resolve().parents[1] / "fixtures"
MIDTERM_DRAFT = FIXTURES / "registrar-2569-2-midterm-draft.pdf"
MIDTERM = FIXTURES / "registrar-2569-1-midterm.pdf"
FINAL = FIXTURES / "registrar-2569-1-final.pdf"
REGISTRAR_FILES = [
    "registrar-2569-1-midterm.pdf",
    "registrar-2569-1-final.pdf",
    "registrar-2569-2-midterm-draft.pdf",
    "registrar-2569-2-final-draft.pdf",
]


def courses_at(result, exam_date, start_time):
    return {
        row.course_id
        for row in result.rows
        if (row.exam_date, row.start_time) == (exam_date, start_time)
    }


@pytest.fixture(scope="module")
def draft_grid():
    return parse_date_grid(MIDTERM_DRAFT)


def test_first_slot_of_the_first_day(draft_grid):
    assert courses_at(draft_grid, date(2027, 1, 9), time(9, 0)) == {"01999035", "01999041"}


def test_buddhist_era_year_is_converted(draft_grid):
    assert min(row.exam_date for row in draft_grid.rows) == date(2027, 1, 9)


def test_descriptions_wrapped_onto_their_own_lines_are_ignored(draft_grid):
    courses = courses_at(draft_grid, date(2027, 1, 12), time(12, 0))
    assert {"01355132", "01355213", "01417111"} <= courses
    assert all(len(course) == 8 and course.isdigit() for course in courses)


def test_lab_and_lecture_notes_become_the_part(draft_grid):
    parts = {
        (row.course_id, row.part)
        for row in draft_grid.rows
        if row.course_id in ("01423113", "01401114")
    }
    assert {
        ("01423113", "lab"),
        ("01423113", "lect"),
        ("01401114", "lab"),
        ("01401114", "lect"),
    } <= parts


def test_department_run_and_online_marks(draft_grid):
    flags = {row.course_id: (row.dept_run, row.online_in_room) for row in draft_grid.rows}
    assert flags["01416311"] == (True, False)
    assert flags["01420112"] == (False, True)


def test_grid_rows_have_no_room_and_apply_to_every_section(draft_grid):
    row = draft_grid.rows[0]
    assert (row.room, row.building, row.sections, row.id_from) == (None, None, [], None)


def test_two_courses_on_one_line_are_both_read():
    result = parse_date_grid(MIDTERM)
    assert {"01101271", "01120321"} <= courses_at(result, date(2026, 8, 21), time(14, 30))


@pytest.mark.parametrize("filename", REGISTRAR_FILES)
def test_no_grid_cell_is_left_unparsed(filename):
    assert parse_date_grid(FIXTURES / filename).unparsed == []


@pytest.mark.parametrize("path", [MIDTERM, FINAL])
def test_every_room_table_row_is_also_in_the_grid(path):
    grid = {(r.course_id, r.exam_date, r.start_time) for r in parse_date_grid(path).rows}
    table = parse_exam_pdf(path).rows
    assert {(r.course_id, r.exam_date, r.start_time) for r in table if r.room} <= grid


@pytest.mark.parametrize("path, extra", [(MIDTERM, 2), (FINAL, 3)])
def test_grid_only_exams_are_department_run_and_have_no_room(path, extra):
    rows = [row for row in parse_exam_pdf(path).rows if row.room is None]
    assert len(rows) == extra
    assert all(row.dept_run for row in rows)


def test_combined_result_keeps_room_table_rows_unchanged():
    combined = parse_exam_pdf(MIDTERM)
    with_rooms = [row for row in combined.rows if row.room is not None]
    assert len(with_rooms) == 541
