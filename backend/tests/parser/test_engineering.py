import re
from datetime import date, time
from functools import cache
from pathlib import Path

import pdfplumber
import pytest

from app.ingest.parser.engineering import parse_engineering_pdf, read_exam_date

FIXTURES = Path(__file__).resolve().parents[1] / "fixtures"
MIDTERM = FIXTURES / "eng-2569-2-midterm.pdf"
FINAL = FIXTURES / "eng-2569-2-final.pdf"

parse = cache(parse_engineering_pdf)


def courses_at(result, exam_date, start_time):
    return {
        row.course_id
        for row in result.rows
        if (row.exam_date, row.start_time) == (exam_date, start_time)
    }


@pytest.mark.parametrize("path", [MIDTERM, FINAL])
def test_every_course_code_on_the_pages_becomes_a_row(path):
    with pdfplumber.open(path) as pdf:
        codes = sum(len(re.findall(r"(?<!\d)\d{8}(?!\d)", p.extract_text())) for p in pdf.pages)
    assert len(parse(path).rows) == codes


@pytest.mark.parametrize("path", [MIDTERM, FINAL])
def test_nothing_is_left_unparsed(path):
    assert parse(path).unparsed == []


def test_a_day_split_over_several_table_rows_is_one_day():
    result = parse(MIDTERM)
    assert courses_at(result, date(2027, 1, 9), time(8, 0)) == {"01202211", "01205324", "01208111"}
    assert courses_at(result, date(2027, 1, 9), time(12, 0)) == {
        "01202316",
        "01204371",
        "01205217",
        "01206251",
        "01210231",
    }
    assert courses_at(result, date(2027, 1, 14), time(8, 0)) >= {"01203211", "01218313"}


def test_midterm_slots_and_days():
    result = parse(MIDTERM)
    assert {(row.start_time, row.end_time) for row in result.rows} == {
        (time(8, 0), time(11, 0)),
        (time(12, 0), time(15, 0)),
        (time(16, 0), time(19, 0)),
    }
    assert {row.exam_date for row in result.rows} == {date(2027, 1, d) for d in range(9, 18)}


def test_final_slots_and_days():
    result = parse(FINAL)
    assert {(row.start_time, row.end_time) for row in result.rows} == {
        (time(9, 0), time(12, 0)),
        (time(13, 0), time(16, 0)),
    }
    assert {row.exam_date for row in result.rows} == {date(2027, 3, d) for d in range(15, 27)}


def test_rows_have_no_room_and_apply_to_every_section():
    row = parse(FINAL).rows[0]
    assert (row.room, row.building, row.sections, row.id_years) == (None, None, [], [])


@pytest.mark.parametrize(
    "text, expected",
    [
        ("เสาร์\n9 ม.ค.70", date(2027, 1, 9)),
        ("จันทร์\n15 ม.ี ค.70", date(2027, 3, 15)),
        ("พฤหัสบดี\n18 ม.ี ค.70", date(2027, 3, 18)),
        ("ศุกร์\n15 ม.ค.70", date(2027, 1, 15)),
        ("อังคาร 12 ก.พ.70", date(2027, 2, 12)),
    ],
)
def test_january_and_march_are_told_apart_by_weekday(text, expected):
    assert read_exam_date(text) == expected


def test_a_date_that_fits_neither_month_is_not_guessed():
    assert read_exam_date("พุธ 15 ม.ค.70") is None
