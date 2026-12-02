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
GOOD_ROWS = 30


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


def good_rows(count=GOOD_ROWS):
    return [make_row(course_id=f"0100{index:04d}") for index in range(count)]


def report(rows, facts=FACTS, unparsed=None, previous_count=None):
    return checks(ParseResult(rows=rows, unparsed=unparsed or []), facts, previous_count)


def flagged(row, **report_args):
    result = report(good_rows() + [row], **report_args)
    assert result.blocking == []
    return result.row_problems.get(GOOD_ROWS)


def test_clean_rows_pass_with_nothing_flagged():
    result = report(good_rows())
    assert result.blocking == []
    assert result.row_problems == {}


def test_no_rows_blocks_the_document():
    assert report([]).blocking == ["no exam rows were found"]


def test_a_term_that_cannot_be_read_blocks_the_document():
    facts = DocumentFacts("69/1", "midterm", "bangkhen", False)
    assert "69/1" in report(good_rows(), facts=facts).blocking[0]


class TestFlaggedRows:
    def test_a_short_course_id_flags_that_row_only(self):
        result = report(good_rows() + [make_row(course_id="0141921")])
        assert list(result.row_problems) == [GOOD_ROWS]
        assert "8 digits" in result.row_problems[GOOD_ROWS]

    def test_a_date_before_the_term_is_flagged(self):
        assert "outside the term" in flagged(make_row(exam_date=date(2025, 8, 18)))

    def test_a_date_after_the_term_is_flagged(self):
        assert flagged(make_row(exam_date=date(2027, 8, 18)))

    def test_a_date_with_the_buddhist_year_left_unconverted_is_flagged(self):
        assert flagged(make_row(exam_date=date(2569, 8, 18)))

    def test_a_date_inside_the_term_but_far_from_the_exam_week_is_flagged(self):
        assert "far from the other exams" in flagged(make_row(exam_date=date(2026, 11, 20)))

    def test_first_term_covers_june_to_december(self):
        for day in (date(2026, 6, 1), date(2026, 12, 31)):
            rows = [make_row(exam_date=day) for _ in range(GOOD_ROWS)]
            assert report(rows).row_problems == {}

    def test_second_term_runs_into_the_next_calendar_year(self):
        facts = DocumentFacts("2569/2", "final", "bangkhen", False)
        for day in (date(2026, 10, 1), date(2027, 3, 15), date(2027, 6, 30)):
            rows = [make_row(exam_date=day) for _ in range(GOOD_ROWS)]
            assert report(rows, facts=facts).row_problems == {}

    def test_term_window_for_summer_term(self):
        assert term_window("2569/3") == (date(2027, 3, 1), date(2027, 9, 30))

    def test_term_window_rejects_an_unknown_semester(self):
        assert term_window("2569/4") is None

    @pytest.mark.parametrize(
        ("start", "end"),
        [(time(9, 0), time(11, 0)), (time(14, 30), time(16, 30)), (time(8, 0), time(11, 0))],
    )
    def test_ordinary_slots_are_not_flagged(self, start, end):
        assert flagged(make_row(start_time=start, end_time=end)) is None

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
    def test_impossible_slots_are_flagged(self, start, end):
        assert flagged(make_row(start_time=start, end_time=end))

    def test_a_nine_digit_bound_is_flagged(self):
        problem = flagged(make_row(id_from="691001684", id_to="6911003423"))
        assert "691001684" in problem

    def test_a_range_running_backwards_is_flagged(self):
        assert "runs backwards" in flagged(make_row(id_from="6810500037", id_to="6810202943"))

    def test_a_typo_that_keeps_ten_digits_is_caught_by_the_order(self):
        assert flagged(make_row(id_from="6810406271", id_to="3811003138"))

    def test_a_year_prefix_of_three_digits_is_flagged(self):
        assert flagged(make_row(id_years=["651"]))

    def test_good_prefixes_and_range_are_not_flagged(self):
        row = make_row(id_years=["63", "64"], id_from="6710100740", id_to="6710406644")
        assert flagged(row) is None

    def test_several_problems_on_one_row_are_all_reported(self):
        problem = flagged(make_row(exam_date=date(2025, 8, 18), id_from="12345"))
        assert "outside the term" in problem
        assert "12345" in problem


class TestBlockingTheDocument:
    def test_an_unparsed_line_blocks_with_its_page_and_reason(self):
        line = UnparsedRow(page=7, cells=["x"], reason="no room")
        result = report(good_rows(), unparsed=[line])
        assert len(result.blocking) == 1
        assert "page 7: no room" in result.blocking[0]

    def test_too_many_different_slots_block(self):
        rows = [
            make_row(start_time=time(hour, 0), end_time=time(hour + 2, 0)) for hour in range(8, 14)
        ]
        assert any("different time slots" in problem for problem in report(rows).blocking)

    def test_a_parser_can_allow_more_slots_for_its_own_format(self):
        rows = [
            make_row(start_time=time(hour, 0), end_time=time(hour + 2, 0)) for hour in range(8, 14)
        ]
        parsed = ParseResult(rows=rows, unparsed=[], most_slots=30)
        assert checks(parsed, FACTS).blocking == []

    def test_when_more_than_a_tenth_of_the_rows_fail_the_parser_is_the_suspect(self):
        rows = good_rows(26) + [make_row(id_from="12345") for _ in range(4)]
        assert report(rows).blocking == ["4 of 30 rows failed their checks"]

    def test_a_tenth_flagged_still_publishes(self):
        rows = good_rows(27) + [make_row(id_from="12345") for _ in range(3)]
        assert report(rows).blocking == []

    def test_no_previous_version_means_nothing_to_compare(self):
        assert report(good_rows(), previous_count=None).blocking == []

    def test_a_small_drop_passes(self):
        assert report(good_rows(), previous_count=40).blocking == []

    def test_a_drop_of_exactly_thirty_percent_passes(self):
        assert report(good_rows(30), previous_count=42).blocking == []

    def test_a_big_drop_blocks(self):
        result = report(good_rows(30), previous_count=60)
        assert result.blocking == ["30 rows, but the previous version had 60"]

    def test_a_big_increase_does_not_block(self):
        assert report(good_rows(30), previous_count=10).blocking == []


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
def test_the_real_documents_pass_with_nothing_flagged(name):
    parsed, facts = parse_fixture(name)
    result = checks(parsed, facts)
    assert result.blocking == []
    assert result.row_problems == {}


def test_the_real_midterm_is_published_with_only_the_typo_rows_flagged():
    parsed, facts = parse_fixture("registrar-2569-1-midterm")
    result = checks(parsed, facts)
    assert result.blocking == []
    courses = {parsed.rows[index].course_id for index in result.row_problems}
    assert courses == {"01417111", "01417116", "01422111"}
    assert len(result.row_problems) == 4
