from collections import Counter
from dataclasses import dataclass


@dataclass
class ExamMatch:
    entry: object
    row: object
    check_again: bool = False


@dataclass
class ExamMatches:
    found: list[ExamMatch]
    missing: list
    unsure: set


def read_student_code(student_code):
    if not (student_code.isascii() and student_code.isdigit()):
        raise ValueError("student code must be digits only")
    return student_code


def read_section(section_code):
    try:
        return int(section_code)
    except ValueError:
        return None


def read_part(section_type):
    kind = section_type.strip().lower()
    if kind.startswith("lect"):
        return "lect"
    if kind.startswith("lab"):
        return "lab"
    return None


def suffix_fits(row, entry):
    if row.course_suffix is None or entry.course_suffix is None:
        return True
    return row.course_suffix == entry.course_suffix


def section_fits(row, entry):
    if not row.sections:
        return True
    return read_section(entry.section_code) in row.sections


def part_fits(row, entry):
    kind = read_part(entry.section_type_en)
    return row.part is None or kind is None or row.part == kind


def usable_bound(bound, student_code):
    return bound is None or (bound.isdigit() and len(bound) == len(student_code))


def in_range(row, student_code):
    if not (usable_bound(row.id_from, student_code) and usable_bound(row.id_to, student_code)):
        return False
    if row.id_from is not None and student_code < row.id_from:
        return False
    return row.id_to is None or student_code <= row.id_to


def id_fits(row, student_code):
    has_years = bool(row.id_years)
    has_range = row.id_from is not None or row.id_to is not None
    if not has_years and not has_range:
        return True
    if has_years and student_code[:2] in [str(year) for year in row.id_years]:
        return True
    return has_range and in_range(row, student_code)


def row_applies(row, entry, student_code):
    return (
        suffix_fits(row, entry)
        and section_fits(row, entry)
        and part_fits(row, entry)
        and id_fits(row, student_code)
    )


def exam_key(row):
    return (row.course_id, row.exam_date, row.start_time, row.end_time, row.room)


def course_key(entry):
    return (entry.course_id, entry.course_suffix)


def flag_uncertain(found, unsure):
    slots = Counter(
        (match.row.course_id, match.row.exam_date, match.row.start_time) for match in found
    )
    for match in found:
        row = match.row
        same_slot = slots[(row.course_id, row.exam_date, row.start_time)] > 1
        match.check_again = same_slot or course_key(match.entry) in unsure


def unique_classes(classes):
    seen = set()
    for entry in classes:
        key = (entry.course_id, entry.course_suffix, entry.section_code, entry.section_type_en)
        if key not in seen:
            seen.add(key)
            yield entry


def lecture_rows_by_lab_section(entries, rows, student_code):
    lectures = [entry for entry in entries if read_part(entry.section_type_en) == "lect"]
    labs = [entry for entry in entries if read_part(entry.section_type_en) == "lab"]
    lecture_rows = [
        row for row in rows if row.part == "lect" and row.sections and row.problem is None
    ]
    if not labs or not lecture_rows:
        return []
    if any(row_applies(row, entry, student_code) for row in lecture_rows for entry in lectures):
        return []
    return [
        (entry, row)
        for entry in labs
        for row in lecture_rows
        if suffix_fits(row, entry) and section_fits(row, entry) and id_fits(row, student_code)
    ]


def match_exams(classes, student_code, rows):
    student_code = read_student_code(student_code)
    rows_by_course = {}
    for row in rows:
        rows_by_course.setdefault(row.course_id, []).append(row)

    found = []
    seen = set()
    first_entry = {}
    entries_by_course = {}
    matched_courses = set()
    unsure = set()
    for entry in unique_classes(classes):
        course = course_key(entry)
        first_entry.setdefault(course, entry)
        entries_by_course.setdefault(course, []).append(entry)
        for row in rows_by_course.get(entry.course_id, []):
            if row.problem is not None:
                if suffix_fits(row, entry):
                    unsure.add(course)
                continue
            if not row_applies(row, entry, student_code):
                continue
            matched_courses.add(course)
            if exam_key(row) not in seen:
                seen.add(exam_key(row))
                found.append(ExamMatch(entry, row))

    borrowed = []
    for course, entries in entries_by_course.items():
        rows_of_course = rows_by_course.get(course[0], [])
        for entry, row in lecture_rows_by_lab_section(entries, rows_of_course, student_code):
            matched_courses.add(course)
            if exam_key(row) not in seen:
                seen.add(exam_key(row))
                borrowed.append(ExamMatch(entry, row))
    found += borrowed

    found.sort(key=lambda match: (match.row.exam_date, match.row.start_time, match.row.course_id))
    flag_uncertain(found, unsure)
    for match in borrowed:
        match.check_again = True
    missing = [entry for course, entry in first_entry.items() if course not in matched_courses]
    return ExamMatches(found, missing, unsure)
