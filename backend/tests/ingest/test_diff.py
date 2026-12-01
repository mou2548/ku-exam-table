from datetime import date, time

from app.ingest.diff import changed_courses
from app.ingest.parser.models import ParsedRow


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
        "page": 1,
    }
    values.update(fields)
    return ParsedRow(**values)


def test_identical_versions_have_no_changes():
    rows = [make_row(), make_row(course_id="01355304")]
    assert not changed_courses(rows, list(rows))


def test_a_new_course_is_added():
    changes = changed_courses([make_row()], [make_row(), make_row(course_id="01355304")])
    assert changes.added == ["01355304"]
    assert changes.removed == []
    assert changes.changed == []


def test_a_missing_course_is_removed():
    changes = changed_courses([make_row(), make_row(course_id="01355304")], [make_row()])
    assert changes.removed == ["01355304"]


def test_a_moved_room_date_or_time_is_a_change():
    old = [make_row()]
    for moved in (
        make_row(room="LH 2 - 100"),
        make_row(exam_date=date(2026, 8, 19)),
        make_row(start_time=time(12, 0), end_time=time(14, 0)),
    ):
        assert changed_courses(old, [moved]).changed == ["01419211"]


def test_a_new_section_row_is_a_change_to_that_course():
    changes = changed_courses([make_row()], [make_row(), make_row(sections=[2])])
    assert changes.changed == ["01419211"]


def test_row_order_and_page_numbers_do_not_matter():
    old = [make_row(page=1), make_row(sections=[2], page=1)]
    new = [make_row(sections=[2], page=5), make_row(page=6)]
    assert not changed_courses(old, new)


def test_results_are_sorted():
    new = [make_row(course_id="03"), make_row(course_id="01"), make_row(course_id="02")]
    assert changed_courses([], new).added == ["01", "02", "03"]
