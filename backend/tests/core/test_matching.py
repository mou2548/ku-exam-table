from datetime import date, time

import pytest

from app.core.matching import match_exams
from app.db.models import ExamRow
from app.ingest.parser.models import ParsedRow
from app.myku.models import ClassEntry

STUDENT = "6810200000"


def make_row(**fields):
    values = {
        "course_id": "01419211",
        "course_suffix": None,
        "sections": [],
        "id_years": [],
        "id_from": None,
        "id_to": None,
        "exam_date": date(2026, 10, 5),
        "start_time": time(9, 0),
        "end_time": time(11, 0),
        "room": "LH 1 - 331",
        "building": None,
        "part": None,
        "dept_run": False,
        "online_in_room": False,
        "page": 1,
    }
    values.update(fields)
    return ParsedRow(**values)


def make_class(course="01419211", suffix="67", section="1", kind="Lecture", day="MON"):
    subject_code = f"{course}-{suffix}" if suffix else course
    return ClassEntry(
        subject_code=subject_code,
        section_code=section,
        section_type_en=kind,
        day_w=day,
        time_from="09:00",
        time_to="12:00",
    )


def rooms(result):
    return [match.row.room for match in result.found]


def test_student_with_no_classes_has_no_exams():
    result = match_exams([], STUDENT, [make_row()])
    assert result.found == []
    assert result.missing == []


def test_no_rows_at_all_marks_every_course_missing():
    classes = [make_class("01419211"), make_class("01355304")]
    result = match_exams(classes, STUDENT, [])
    assert result.found == []
    assert [entry.course_id for entry in result.missing] == ["01419211", "01355304"]


def test_row_for_another_course_is_ignored():
    result = match_exams([make_class("01419211")], STUDENT, [make_row(course_id="01355304")])
    assert result.found == []
    assert len(result.missing) == 1


def test_the_match_carries_the_class_it_came_from():
    entry = make_class()
    row = make_row()
    match = match_exams([entry], STUDENT, [row]).found[0]
    assert match.entry is entry
    assert match.row is row


def test_matching_works_on_database_rows_too():
    row = ExamRow(
        course_id="01419211",
        course_suffix=None,
        sections=[1],
        id_years=["68"],
        id_from=None,
        id_to=None,
        exam_date=date(2026, 10, 5),
        start_time=time(9, 0),
        end_time=time(11, 0),
        room="LH 1 - 331",
        part=None,
        dept_run=False,
        online_in_room=False,
        contact_instructor=False,
        page=1,
    )
    assert match_exams([make_class()], STUDENT, [row]).found[0].row is row


class TestSuffix:
    def test_row_without_suffix_applies_to_every_suffix(self):
        row = make_row(course_suffix=None)
        for suffix in ("60", "65", "68"):
            assert match_exams([make_class(suffix=suffix)], STUDENT, [row]).found

    def test_row_with_suffix_applies_to_the_same_suffix(self):
        row = make_row(course_suffix="65")
        assert match_exams([make_class(suffix="65")], STUDENT, [row]).found

    def test_row_with_suffix_skips_other_suffixes(self):
        row = make_row(course_suffix="65")
        assert match_exams([make_class(suffix="68")], STUDENT, [row]).found == []

    def test_each_curriculum_gets_its_own_room(self):
        rows = [
            make_row(course_suffix="63", room="LH 1 - 331"),
            make_row(course_suffix="68", room="LH 2 - 100"),
        ]
        result = match_exams([make_class(suffix="68")], STUDENT, rows)
        assert rooms(result) == ["LH 2 - 100"]

    def test_class_without_suffix_still_gets_a_suffixed_row(self):
        row = make_row(course_suffix="65")
        assert match_exams([make_class(suffix=None)], STUDENT, [row]).found


class TestSections:
    def test_empty_sections_means_every_section(self):
        row = make_row(sections=[])
        for section in ("1", "2", "800"):
            assert match_exams([make_class(section=section)], STUDENT, [row]).found

    def test_listed_section_matches(self):
        row = make_row(sections=[1, 2])
        assert match_exams([make_class(section="2")], STUDENT, [row]).found

    def test_unlisted_section_does_not_match(self):
        row = make_row(sections=[1, 2])
        assert match_exams([make_class(section="3")], STUDENT, [row]).found == []

    def test_section_with_leading_zero_matches(self):
        row = make_row(sections=[1])
        assert match_exams([make_class(section="01")], STUDENT, [row]).found

    def test_section_codes_are_read_as_numbers_not_as_prefixes(self):
        row = make_row(sections=[1])
        assert match_exams([make_class(section="11")], STUDENT, [row]).found == []

    def test_section_that_is_not_a_number_misses_a_section_row(self):
        row = make_row(sections=[1])
        assert match_exams([make_class(section="1A")], STUDENT, [row]).found == []

    def test_section_that_is_not_a_number_still_gets_an_all_sections_row(self):
        row = make_row(sections=[])
        assert match_exams([make_class(section="1A")], STUDENT, [row]).found

    def test_rows_split_by_section_give_each_student_their_own_room(self):
        rows = [
            make_row(sections=[1], room="LH 1 - 331"),
            make_row(sections=[2], room="LH 1 - 332"),
        ]
        assert rooms(match_exams([make_class(section="2")], STUDENT, rows)) == ["LH 1 - 332"]


class TestStudentIdRestriction:
    def test_row_without_restriction_applies_to_everyone(self):
        assert match_exams([make_class()], STUDENT, [make_row()]).found

    def test_year_prefix_matches_first_two_digits(self):
        row = make_row(id_years=["63", "64", "65"])
        assert match_exams([make_class()], "6510000000", [row]).found

    def test_other_year_prefix_does_not_match(self):
        row = make_row(id_years=["63", "64", "65"])
        assert match_exams([make_class()], "6610000000", [row]).found == []

    def test_year_prefix_is_not_found_in_the_middle_of_the_code(self):
        row = make_row(id_years=["65"])
        assert match_exams([make_class()], "6510000000"[::-1], [row]).found == []

    def test_range_includes_both_ends(self):
        row = make_row(id_from="6710100740", id_to="6710406644")
        for code in ("6710100740", "6710406644", "6710200000"):
            assert match_exams([make_class()], code, [row]).found

    def test_range_excludes_codes_just_outside(self):
        row = make_row(id_from="6710100740", id_to="6710406644")
        for code in ("6710100739", "6710406645"):
            assert match_exams([make_class()], code, [row]).found == []

    def test_range_with_only_a_lower_bound(self):
        row = make_row(id_from="6710100740")
        assert match_exams([make_class()], "6899999999", [row]).found
        assert match_exams([make_class()], "6710100739", [row]).found == []

    def test_range_with_only_an_upper_bound(self):
        row = make_row(id_to="6710406644")
        assert match_exams([make_class()], "6000000001", [row]).found
        assert match_exams([make_class()], "6710406645", [row]).found == []

    def test_year_prefixes_and_range_are_either_or(self):
        row = make_row(id_years=["63", "64", "65", "66"], id_from="6710100740", id_to="6710406644")
        by_prefix = match_exams([make_class()], "6510000000", [row])
        by_range = match_exams([make_class()], "6710200000", [row])
        by_neither = match_exams([make_class()], "6810200000", [row])
        assert by_prefix.found
        assert by_range.found
        assert by_neither.found == []

    def test_prefix_does_not_rescue_a_student_when_only_a_range_is_listed(self):
        row = make_row(id_from="6710100740", id_to="6710406644")
        assert match_exams([make_class()], "6710000000", [row]).found == []

    def test_a_bound_with_a_missing_digit_never_matches_anyone(self):
        row = make_row(id_from="691001684", id_to="6911003423")
        for code in ("6910000000", "6910016840", "6911000000", "6911003423"):
            assert match_exams([make_class()], code, [row]).found == []

    def test_a_bound_with_a_typo_that_makes_the_range_run_backwards_matches_nobody(self):
        row = make_row(id_from="6810406271", id_to="3811003138")
        for code in ("3811003138", "6810406271", "6811000000", "5000000000"):
            assert match_exams([make_class()], code, [row]).found == []

    def test_a_bound_that_is_not_digits_matches_nobody(self):
        row = make_row(id_from="68104O6271", id_to="6811003138")
        assert match_exams([make_class()], "6811000000", [row]).found == []

    def test_a_broken_range_does_not_stop_the_year_prefix_from_working(self):
        row = make_row(id_years=["65"], id_from="691001684", id_to="6911003423")
        assert match_exams([make_class()], "6510000000", [row]).found
        assert match_exams([make_class()], "6911000000", [row]).found == []

    def test_a_student_hit_by_a_broken_range_sees_the_course_as_missing(self):
        row = make_row(id_from="691001684", id_to="6911003423")
        result = match_exams([make_class()], "6911000000", [row])
        assert [entry.course_id for entry in result.missing] == ["01419211"]

    def test_section_and_range_must_both_fit(self):
        row = make_row(sections=[1], id_from="6710100740", id_to="6710406644")
        assert match_exams([make_class(section="1")], "6710200000", [row]).found
        assert match_exams([make_class(section="2")], "6710200000", [row]).found == []
        assert match_exams([make_class(section="1")], "6810200000", [row]).found == []

    def test_section_and_year_prefix_must_both_fit(self):
        row = make_row(sections=[1], id_years=["65"])
        assert match_exams([make_class(section="1")], "6510000000", [row]).found
        assert match_exams([make_class(section="2")], "6510000000", [row]).found == []
        assert match_exams([make_class(section="1")], "6610000000", [row]).found == []

    @pytest.mark.parametrize("code", ["", "abc", "6810 200000", "-6810200000", "๖๘๑๐๒๐๐๐๐๐"])
    def test_a_student_code_that_is_not_digits_is_refused(self, code):
        with pytest.raises(ValueError) as error:
            match_exams([make_class()], code, [make_row()])
        assert str(error.value) == "student code must be digits only"


SPLIT_ROWS = [
    make_row(
        sections=[1],
        id_years=["64", "65", "66", "67"],
        id_from="6810100938",
        id_to="6810406891",
        room="LH 1 - 331",
    ),
    make_row(sections=[1], id_from="6810406913", id_to="6811500786", room="LH 1 - 332"),
    make_row(sections=[1], id_from="6811500808", id_to="6811502142", room="LH 1 - 225"),
]


class TestOneCourseSplitIntoRanges:
    def test_student_in_the_first_range(self):
        assert rooms(match_exams([make_class()], "6810200000", SPLIT_ROWS)) == ["LH 1 - 331"]

    def test_older_student_in_section_one_uses_the_year_prefix(self):
        assert rooms(match_exams([make_class()], "6510000000", SPLIT_ROWS)) == ["LH 1 - 331"]

    def test_student_in_the_second_range(self):
        assert rooms(match_exams([make_class()], "6811000000", SPLIT_ROWS)) == ["LH 1 - 332"]

    def test_student_in_the_third_range(self):
        assert rooms(match_exams([make_class()], "6811501000", SPLIT_ROWS)) == ["LH 1 - 225"]

    def test_student_in_the_gap_between_ranges_gets_nothing(self):
        result = match_exams([make_class()], "6810406900", SPLIT_ROWS)
        assert result.found == []
        assert len(result.missing) == 1

    def test_student_in_another_section_gets_nothing(self):
        assert match_exams([make_class(section="2")], "6810200000", SPLIT_ROWS).found == []


class TestLectureAndLab:
    def test_row_without_part_applies_to_both_lecture_and_lab_classes(self):
        row = make_row(part=None)
        assert match_exams([make_class(kind="Lecture")], STUDENT, [row]).found
        assert match_exams([make_class(kind="Laboratory")], STUDENT, [row]).found

    def test_lab_row_applies_only_to_a_lab_class(self):
        row = make_row(part="lab")
        assert match_exams([make_class(kind="Laboratory")], STUDENT, [row]).found
        assert match_exams([make_class(kind="Lecture")], STUDENT, [row]).found == []

    def test_lecture_row_applies_only_to_a_lecture_class(self):
        row = make_row(part="lect")
        assert match_exams([make_class(kind="Lecture")], STUDENT, [row]).found
        assert match_exams([make_class(kind="Laboratory")], STUDENT, [row]).found == []

    def test_class_type_ignores_case_and_spaces(self):
        row = make_row(part="lab")
        assert match_exams([make_class(kind=" LABORATORY ")], STUDENT, [row]).found

    def test_unknown_class_type_still_gets_a_lab_or_lecture_row(self):
        for part in ("lab", "lect"):
            row = make_row(part=part)
            assert match_exams([make_class(kind="Seminar")], STUDENT, [row]).found

    def test_student_with_lecture_and_lab_gets_the_exam_of_each(self):
        rows = [
            make_row(part="lect", sections=[], room="LH 1 - 331"),
            make_row(
                part="lab",
                sections=[11, 17],
                exam_date=date(2026, 10, 7),
                room="SC 45 - 301",
            ),
        ]
        classes = [
            make_class(section="1", kind="Lecture"),
            make_class(section="11", kind="Laboratory"),
        ]
        result = match_exams(classes, STUDENT, rows)
        assert rooms(result) == ["LH 1 - 331", "SC 45 - 301"]

    def test_lab_section_is_not_used_when_the_lecture_section_fits_a_lecture_row(self):
        rows = [
            make_row(part="lect", sections=[1], room="LH 1 - 331"),
            make_row(part="lect", sections=[11], room="LH 3 - 401"),
        ]
        classes = [
            make_class(section="1", kind="Lecture"),
            make_class(section="11", kind="Laboratory"),
        ]
        result = match_exams(classes, STUDENT, rows)
        assert rooms(result) == ["LH 1 - 331"]
        assert not result.found[0].check_again

    def test_lecture_rooms_split_by_lab_section_use_the_lab_section_and_ask_to_check(self):
        rows = [
            make_row(part="lect", sections=[11, 14], room="LH 3 - 401"),
            make_row(part="lect", sections=[12, 13], room="LH 3 - 301"),
            make_row(part="lab", sections=[11], exam_date=date(2026, 10, 7), room="SC 45 - 301"),
        ]
        classes = [
            make_class(section="1", kind="Lecture"),
            make_class(section="11", kind="Laboratory"),
        ]
        result = match_exams(classes, STUDENT, rows)
        assert rooms(result) == ["LH 3 - 401", "SC 45 - 301"]
        lecture, lab = result.found
        assert lecture.check_again
        assert not lab.check_again
        assert result.missing == []

    def test_a_lab_section_in_no_lecture_row_borrows_nothing(self):
        rows = [make_row(part="lect", sections=[12, 13])]
        classes = [
            make_class(section="1", kind="Lecture"),
            make_class(section="11", kind="Laboratory"),
        ]
        result = match_exams(classes, STUDENT, rows)
        assert result.found == []
        assert len(result.missing) == 1

    def test_borrowing_a_lab_section_still_needs_the_student_id_to_fit(self):
        rows = [make_row(part="lect", sections=[11], id_years=[65])]
        classes = [
            make_class(section="1", kind="Lecture"),
            make_class(section="11", kind="Laboratory"),
        ]
        assert match_exams(classes, STUDENT, rows).found == []

    def test_lab_row_without_sections_applies_to_every_lab_section(self):
        row = make_row(part="lab", sections=[])
        for section in ("11", "12", "99"):
            assert match_exams(
                [make_class(section=section, kind="Laboratory")], STUDENT, [row]
            ).found


class TestDuplicates:
    def test_a_class_meeting_twice_a_week_gives_one_exam(self):
        classes = [make_class(day="MON"), make_class(day="THU")]
        assert len(match_exams(classes, STUDENT, [make_row()]).found) == 1

    def test_lecture_and_lab_sharing_a_row_without_part_give_one_exam(self):
        classes = [make_class(kind="Lecture"), make_class(kind="Laboratory")]
        assert len(match_exams(classes, STUDENT, [make_row()]).found) == 1

    def test_an_exam_listed_twice_in_the_pdf_is_shown_once(self):
        rows = [make_row(page=1), make_row(page=2)]
        assert len(match_exams([make_class()], STUDENT, rows).found) == 1

    def test_same_time_in_two_different_rooms_keeps_both(self):
        rows = [make_row(room="LH 1 - 331"), make_row(room="LH 1 - 332")]
        assert rooms(match_exams([make_class()], STUDENT, rows)) == ["LH 1 - 331", "LH 1 - 332"]

    def test_a_course_can_have_exams_on_two_days(self):
        rows = [
            make_row(exam_date=date(2026, 10, 5)),
            make_row(exam_date=date(2026, 10, 9)),
        ]
        assert len(match_exams([make_class()], STUDENT, rows).found) == 2


class TestOrderAndFlags:
    def test_exams_come_back_sorted_by_date_then_time(self):
        rows = [
            make_row(course_id="01355304", exam_date=date(2026, 10, 7), room="C"),
            make_row(
                course_id="01419211", exam_date=date(2026, 10, 5), start_time=time(13, 0), room="B"
            ),
            make_row(
                course_id="01204111", exam_date=date(2026, 10, 5), start_time=time(9, 0), room="A"
            ),
        ]
        classes = [make_class("01355304"), make_class("01419211"), make_class("01204111")]
        assert rooms(match_exams(classes, STUDENT, rows)) == ["A", "B", "C"]

    def test_row_without_a_room_is_still_returned_with_its_flags(self):
        row = make_row(room=None, building=None, dept_run=True, online_in_room=True)
        match = match_exams([make_class()], STUDENT, [row]).found[0]
        assert match.row.room is None
        assert match.row.dept_run
        assert match.row.online_in_room

    def test_contact_instructor_flag_is_kept(self):
        row = make_row(room=None, contact_instructor=True)
        assert match_exams([make_class()], STUDENT, [row]).found[0].row.contact_instructor

    def test_the_input_rows_and_classes_are_not_changed(self):
        rows = [make_row(room="B"), make_row(room="A", exam_date=date(2026, 10, 1))]
        classes = [make_class(day="MON"), make_class(day="THU")]
        match_exams(classes, STUDENT, rows)
        assert [row.room for row in rows] == ["B", "A"]
        assert len(classes) == 2


class TestMissingCourses:
    def test_course_without_a_row_for_this_student_is_missing(self):
        rows = [make_row(sections=[1])]
        result = match_exams([make_class(section="2")], STUDENT, rows)
        assert [entry.course_id for entry in result.missing] == ["01419211"]

    def test_course_is_listed_once_however_many_classes_it_has(self):
        classes = [make_class(day="MON"), make_class(day="THU"), make_class(kind="Laboratory")]
        assert len(match_exams(classes, STUDENT, []).missing) == 1

    def test_course_is_not_missing_when_only_its_lab_has_no_exam(self):
        rows = [make_row(part="lect")]
        classes = [make_class(kind="Lecture"), make_class(section="11", kind="Laboratory")]
        result = match_exams(classes, STUDENT, rows)
        assert len(result.found) == 1
        assert result.missing == []

    def test_missing_courses_keep_the_order_of_the_class_list(self):
        classes = [make_class("01355304"), make_class("01204111"), make_class("01419211")]
        result = match_exams(classes, STUDENT, [make_row(course_id="01204111")])
        assert [entry.course_id for entry in result.missing] == ["01355304", "01419211"]

    def test_same_course_under_two_curricula_is_judged_separately(self):
        rows = [make_row(course_suffix="65")]
        classes = [make_class(suffix="65"), make_class(suffix="68")]
        result = match_exams(classes, STUDENT, rows)
        assert len(result.found) == 1
        assert [entry.course_suffix for entry in result.missing] == ["68"]


class TestCheckAgain:
    def test_a_single_clear_exam_is_not_flagged(self):
        match = match_exams([make_class()], STUDENT, [make_row()]).found[0]
        assert match.check_again is False

    def test_two_rooms_at_the_same_time_are_both_flagged(self):
        rows = [make_row(room="LH 4 - 1002"), make_row(room="LH 4 - 505")]
        found = match_exams([make_class()], STUDENT, rows).found
        assert [match.check_again for match in found] == [True, True]

    def test_the_real_overlap_in_the_final_schedule_is_flagged(self):
        rows = [
            make_row(course_id="01403231", sections=[2], id_years=["67"], room="LH 4 - 1002"),
            make_row(
                course_id="01403231",
                sections=[2],
                id_years=["67"],
                id_from="6810100482",
                id_to="6810405241",
                room="LH 4 - 505",
            ),
            make_row(course_id="01403231", sections=[2], id_years=["65"], room="LH 4 - 504"),
        ]
        classes = [make_class("01403231", section="2")]
        both = match_exams(classes, "6710000000", rows).found
        assert sorted(match.row.room for match in both) == ["LH 4 - 1002", "LH 4 - 505"]
        assert all(match.check_again for match in both)
        alone = match_exams(classes, "6510000000", rows).found
        assert [match.check_again for match in alone] == [False]

    def test_exams_of_one_course_on_different_days_are_not_flagged(self):
        rows = [make_row(exam_date=date(2026, 10, 5)), make_row(exam_date=date(2026, 10, 9))]
        found = match_exams([make_class()], STUDENT, rows).found
        assert [match.check_again for match in found] == [False, False]

    def test_different_courses_at_the_same_time_are_not_flagged_here(self):
        rows = [make_row(course_id="01419211"), make_row(course_id="01355304")]
        classes = [make_class("01419211"), make_class("01355304")]
        found = match_exams(classes, STUDENT, rows).found
        assert [match.check_again for match in found] == [False, False]


class TestRowsThatFailedTheirChecks:
    def test_a_flagged_row_is_never_shown_even_when_it_would_fit(self):
        row = make_row(problem="student ID 691001684 is not 10 digits")
        result = match_exams([make_class()], STUDENT, [row])
        assert result.found == []

    def test_the_student_is_told_to_check_that_course(self):
        row = make_row(problem="range runs backwards")
        result = match_exams([make_class()], STUDENT, [row])
        assert [entry.course_id for entry in result.missing] == ["01419211"]
        assert ("01419211", "67") in result.unsure

    def test_good_rows_of_the_same_course_are_still_shown_but_marked_to_check(self):
        rows = [
            make_row(sections=[1], room="LH 1 - 331"),
            make_row(sections=[2], room="LH 1 - 332", problem="time 09:00-09:00 looks wrong"),
        ]
        result = match_exams([make_class(section="1")], STUDENT, rows)
        assert rooms(result) == ["LH 1 - 331"]
        assert [match.check_again for match in result.found] == [True]

    def test_other_courses_are_not_affected(self):
        rows = [
            make_row(course_id="01355304", room="LH 2 - 100"),
            make_row(course_id="01419211", problem="bad"),
        ]
        classes = [make_class("01355304"), make_class("01419211")]
        result = match_exams(classes, STUDENT, rows)
        assert [match.check_again for match in result.found] == [False]
        assert result.unsure == {("01419211", "67")}

    def test_a_flagged_row_of_another_curriculum_does_not_affect_this_one(self):
        rows = [
            make_row(course_suffix="63", problem="bad"),
            make_row(course_suffix="68", room="LH 2 - 100"),
        ]
        result = match_exams([make_class(suffix="68")], STUDENT, rows)
        assert result.unsure == set()
        assert [match.check_again for match in result.found] == [False]

    def test_a_course_without_flagged_rows_is_not_unsure(self):
        assert match_exams([make_class()], STUDENT, [make_row()]).unsure == set()
