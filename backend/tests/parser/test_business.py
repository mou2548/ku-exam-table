import re
from datetime import date, time
from functools import cache
from pathlib import Path

import pdfplumber
import pytest

from app.ingest.parser.business import BAD_HINT, STRAY_ZERO, parse_business_pdf, read_cell

FIXTURES = Path(__file__).resolve().parents[1] / "fixtures"
PDFS = [
    FIXTURES / "business-2569-1-midterm.pdf",
    FIXTURES / "business-2569-1-final.pdf",
    FIXTURES / "business-2569-2-midterm.pdf",
    FIXTURES / "business-2569-2-final.pdf",
]
MIDTERM = PDFS[2]
FINAL = PDFS[3]

parse = cache(parse_business_pdf)


def rows_of(result, course_id, exam_date):
    return [
        (row.start_time, row.end_time)
        for row in result.rows
        if row.course_id == course_id and row.exam_date == exam_date
    ]


@pytest.mark.parametrize("path", PDFS)
def test_every_course_code_on_the_page_becomes_a_row(path):
    with pdfplumber.open(path) as pdf:
        text = STRAY_ZERO.sub(r"0\1", pdf.pages[0].extract_text(use_text_flow=True))
    codes = set(re.findall(r"(?<!\d)\d{8}(?!\d)", text))
    assert {row.course_id for row in parse(path).rows} == codes


@pytest.mark.parametrize("path", PDFS)
def test_nothing_is_left_unparsed(path):
    assert parse(path).unparsed == []


@pytest.mark.parametrize("path", PDFS)
def test_rows_have_no_room_and_apply_to_every_section(path):
    for row in parse(path).rows:
        assert row.room is None
        assert row.sections == []
        assert (row.id_years, row.id_from, row.id_to) == ([], None, None)


def test_a_course_with_no_hours_in_brackets_takes_the_column_time():
    assert rows_of(parse(FINAL), "01132214", date(2027, 3, 17)) == [(time(9, 0), time(11, 0))]
    assert rows_of(parse(FINAL), "01133314", date(2027, 3, 17)) == [(time(12, 0), time(14, 0))]


def test_hours_in_brackets_replace_the_column_time():
    assert rows_of(parse(FINAL), "01130211", date(2027, 3, 15)) == [(time(8, 0), time(12, 0))]
    assert rows_of(parse(FINAL), "01134422", date(2027, 3, 15)) == [(time(14, 30), time(17, 30))]
    assert rows_of(parse(MIDTERM), "01133223", date(2027, 1, 11)) == [(time(12, 30), time(14, 30))]


def test_two_courses_joined_by_a_comma_share_the_hours_after_them():
    assert rows_of(parse(FINAL), "01130312", date(2027, 3, 23)) == [(time(9, 0), time(12, 0))]
    assert rows_of(parse(FINAL), "01130311", date(2027, 3, 23)) == [(time(9, 0), time(12, 0))]
    result = parse(FINAL)
    suffixes = {
        row.course_id: row.course_suffix
        for row in result.rows
        if row.exam_date == date(2027, 3, 23)
    }
    assert suffixes["01130312"] == "64"
    assert suffixes["01130311"] == "60"


def test_text_drawn_twice_in_the_same_place_is_one_row():
    assert rows_of(parse(FINAL), "01130112", date(2027, 3, 17)) == [(time(9, 0), time(12, 0))]


def test_a_stray_space_inside_a_course_code_is_closed_up():
    assert rows_of(parse(MIDTERM), "01134325", date(2027, 1, 12)) == [(time(12, 0), time(14, 0))]


def test_weekend_exam_days_are_read():
    assert {row.exam_date for row in parse(MIDTERM).rows} == {
        date(2027, 1, day) for day in range(9, 18)
    }
    assert {row.exam_date for row in parse(FINAL).rows} >= {date(2027, 3, 20), date(2027, 3, 21)}


class TestReadCell:
    def test_plain_codes_have_no_hours(self):
        assert read_cell("01130111 01132214") == [
            ("01130111", None, None),
            ("01132214", None, None),
        ]

    def test_the_hours_belong_to_the_code_before_them(self):
        found = read_cell("01130211 (8-12) 01132391")
        assert found == [("01130211", None, (time(8, 0), time(12, 0))), ("01132391", None, None)]

    def test_hours_can_follow_without_a_space_and_carry_minutes(self):
        assert read_cell("01133313(10-12)") == [("01133313", None, (time(10, 0), time(12, 0)))]
        assert read_cell("01134422 (14.30-17.30)") == [
            ("01134422", None, (time(14, 30), time(17, 30)))
        ]

    def test_a_missing_closing_bracket_still_reads(self):
        assert read_cell("01130313 (13-16") == [("01130313", None, (time(13, 0), time(16, 0)))]

    def test_a_suffix_stays_with_its_code(self):
        assert read_cell("01130421-64 (9-12)") == [("01130421", "64", (time(9, 0), time(12, 0)))]

    def test_a_comma_chain_shares_one_set_of_hours(self):
        hours = (time(13, 0), time(16, 0))
        assert read_cell("01130312-64, 01130311-60 (13-16)") == [
            ("01130312", "64", hours),
            ("01130311", "60", hours),
        ]

    def test_impossible_hours_are_marked_instead_of_guessed(self):
        assert read_cell("01130111 (25-26)") == [("01130111", None, BAD_HINT)]
        assert read_cell("01130111 (12-9)") == [("01130111", None, BAD_HINT)]

    def test_a_longer_number_is_not_a_course_code(self):
        assert read_cell("0113011100") == []
