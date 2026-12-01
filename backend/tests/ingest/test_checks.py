from datetime import date, time
from functools import cache
from pathlib import Path

import pytest

from app.ingest.checks import checks, term_window
from app.ingest.parser.combined import parse_exam_pdf
from app.ingest.parser.document import DocumentFacts, read_document_facts
from app.ingest.parser.engineering import parse_engineering_pdf
from app.ingest.parser.models import ParsedRow, ParseResult, UnparsedRow

FIXTURES = Path(__file__).resolve().parents[1] / "fixtures"
FACTS = DocumentFacts(term="2569/1", exam_type="midterm", campus="bangkhen", is_draft=False)


def make_row(**fields):
    values = {
        "course_id": "01419211",
        "course_suffix": None,
        "sections": [1],
        "id_years": [],
        "id_from": None,
        "id_to": None,
        "exam_date": date(2026, 8, 18),
        "start_time": time(9, 0),
        "end_time": time(11, 0),
        "room": "LH 1 - 331",
        "building": None,
        "part": None,
        "dept_run": False,
        "online_in_room": False,
        "page": 3,
    }
    values.update(fields)
    return ParsedRow(**values)


def run(rows, facts=FACTS, unparsed=None, previous_count=None):
    return checks(ParseResult(rows=rows, unparsed=unparsed or []), facts, previous_count)


def test_clean_rows_pass():
    assert run([make_row(), make_row(course_id="01355304")]) == []


def test_no_rows_is_a_problem():
    assert run([]) == ["no exam rows were found"]


class TestCourseIds:
    def test_a_short_course_id_is_reported_with_its_page(self):
        problems = run([make_row(course_id="0141921")])
        assert len(problems) == 1
        assert "page 3 course 0141921" in problems[0]

    def test_a_course_id_with_letters_is_reported(self):
        assert run([make_row(course_id="0141921A")])


class TestDates:
    def test_a_date_before_the_term_is_reported(self):
        assert run([make_row(exam_date=date(2025, 8, 18))])

    def test_a_date_after_the_term_is_reported(self):
        assert run([make_row(exam_date=date(2027, 8, 18))])

    def test_first_term_covers_june_to_december(self):
        for day in (date(2026, 6, 1), date(2026, 12, 31)):
            assert run([make_row(exam_date=day)]) == []

    def test_second_term_runs_into_the_next_calendar_year(self):
        facts = DocumentFacts("2569/2", "final", "bangkhen", False)
        for day in (date(2026, 10, 1), date(2027, 3, 15), date(2027, 6, 30)):
            assert run([make_row(exam_date=day)], facts=facts) == []

    def test_a_wrong_buddhist_year_read_as_the_same_year_is_caught(self):
        assert run([make_row(exam_date=date(2569, 8, 18))])

    def test_exam_dates_spread_over_more_than_a_month_are_reported(self):
        rows = [make_row(exam_date=date(2026, 8, 1)), make_row(exam_date=date(2026, 10, 15))]
        assert any("more than a month" in problem for problem in run(rows))

    def test_a_term_that_cannot_be_read_is_reported(self):
        facts = DocumentFacts("69/1", "midterm", "bangkhen", False)
        assert any("69/1" in problem for problem in run([make_row()], facts=facts))

    def test_term_window_for_summer_term(self):
        assert term_window("2569/3") == (date(2027, 3, 1), date(2027, 9, 30))

    def test_term_window_rejects_an_unknown_semester(self):
        assert term_window("2569/4") is None


class TestTimes:
    @pytest.mark.parametrize(
        ("start", "end"),
        [(time(9, 0), time(11, 0)), (time(14, 30), time(16, 30)), (time(8, 0), time(11, 0))],
    )
    def test_ordinary_slots_pass(self, start, end):
        assert run([make_row(start_time=start, end_time=end)]) == []

    @pytest.mark.parametrize(
        ("start", "end"),
        [
            (time(11, 0), time(9, 0)),
            (time(9, 0), time(9, 0)),
            (time(5, 0), time(7, 0)),
            (time(19, 0), time(22, 0)),
            (time(9, 0), time(14, 0)),
        ],
    )
    def test_impossible_slots_are_reported(self, start, end):
        assert run([make_row(start_time=start, end_time=end)])

    def test_too_many_different_slots_are_reported(self):
        rows = [
            make_row(start_time=time(hour, 0), end_time=time(hour + 2, 0)) for hour in range(8, 14)
        ]
        assert any("different time slots" in problem for problem in run(rows))


class TestUnparsedLines:
    def test_an_unparsed_line_is_reported_with_its_page_and_reason(self):
        line = UnparsedRow(page=7, cells=["x"], reason="no room")
        problems = run([make_row()], unparsed=[line])
        assert len(problems) == 1
        assert "page 7: no room" in problems[0]


class TestStudentIds:
    def test_a_nine_digit_bound_is_reported(self):
        problems = run([make_row(id_from="691001684", id_to="6911003423")])
        assert len(problems) == 1
        assert "691001684" in problems[0]
        assert "page 3 course 01419211" in problems[0]

    def test_a_bound_with_a_wrong_first_digit_still_has_ten_digits_so_only_order_can_catch_it(self):
        problems = run([make_row(id_from="6810406271", id_to="3811003138")])
        assert any("runs backwards" in problem for problem in problems)

    def test_a_range_running_backwards_is_reported(self):
        assert run([make_row(id_from="6810500037", id_to="6810202943")])

    def test_a_year_prefix_of_three_digits_is_reported(self):
        assert run([make_row(id_years=["651"])])

    def test_good_prefixes_and_range_pass(self):
        row = make_row(id_years=["63", "64"], id_from="6710100740", id_to="6710406644")
        assert run([row]) == []

    def test_many_bad_rows_are_summarized_not_listed_in_full(self):
        rows = [make_row(id_from="12345", id_to="6911003423") for _ in range(9)]
        problems = run(rows)
        assert len(problems) == 1
        assert "and 4 more" in problems[0]


class TestRowCount:
    def test_no_previous_version_means_nothing_to_compare(self):
        assert run([make_row()] * 10, previous_count=None) == []

    def test_a_small_change_passes(self):
        assert run([make_row()] * 10, previous_count=12) == []

    def test_a_change_of_exactly_thirty_percent_passes(self):
        assert run([make_row()] * 7, previous_count=10) == []

    def test_a_big_drop_is_reported(self):
        problems = run([make_row()] * 6, previous_count=10)
        assert problems == ["6 rows, but the previous version had 10"]

    def test_a_big_jump_is_reported(self):
        assert run([make_row()] * 14, previous_count=10)


@cache
def parse_fixture(name):
    path = FIXTURES / f"{name}.pdf"
    parse = parse_engineering_pdf if name.startswith("eng") else parse_exam_pdf
    return parse(path), read_document_facts(path)


@pytest.mark.parametrize(
    "name",
    [
        "registrar-2569-1-final",
        "registrar-2569-2-midterm-draft",
        "registrar-2569-2-final-draft",
        "eng-2569-2-midterm",
        "eng-2569-2-final",
    ],
)
def test_the_real_documents_pass(name):
    parsed, facts = parse_fixture(name)
    assert checks(parsed, facts) == []


def test_the_real_midterm_with_typos_in_student_ids_is_caught():
    parsed, facts = parse_fixture("registrar-2569-1-midterm")
    problems = checks(parsed, facts)
    assert len(problems) == 1
    for course in ("01417111", "01417116", "01422111"):
        assert course in problems[0]
