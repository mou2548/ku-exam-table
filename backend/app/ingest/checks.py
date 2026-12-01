import re
from datetime import date, time, timedelta

from app.ingest.parser.registrar import BUDDHIST_ERA_OFFSET

EXAM_ID_LENGTH = 10
YEAR_PREFIX_LENGTH = 2
EARLIEST_START = time(7, 0)
LATEST_END = time(21, 0)
LONGEST_EXAM = timedelta(hours=4)
MOST_SLOTS = 4
LONGEST_EXAM_PERIOD = timedelta(days=31)
MAX_ROW_COUNT_CHANGE = 0.30
MAX_EXAMPLES = 5


def summarize(message, examples):
    if not examples:
        return []
    shown = "; ".join(examples[:MAX_EXAMPLES])
    more = len(examples) - MAX_EXAMPLES
    suffix = f" (and {more} more)" if more > 0 else ""
    return [f"{message}: {shown}{suffix}"]


def term_window(term):
    match = re.fullmatch(r"(\d{4})/([123])", term)
    if match is None:
        return None
    year = int(match.group(1)) - BUDDHIST_ERA_OFFSET
    if match.group(2) == "1":
        return date(year, 6, 1), date(year, 12, 31)
    if match.group(2) == "2":
        return date(year, 10, 1), date(year + 1, 6, 30)
    return date(year + 1, 3, 1), date(year + 1, 9, 30)


def where(row):
    return f"page {row.page} course {row.course_id}"


def check_course_ids(rows):
    bad = [where(row) for row in rows if not re.fullmatch(r"\d{8}", row.course_id)]
    return summarize("course ID is not 8 digits", bad)


def check_dates(rows, term):
    if not rows:
        return []
    window = term_window(term)
    if window is None:
        return [f"term {term} is not in the form 2569/1"]
    problems = []
    outside = [
        f"{where(row)} on {row.exam_date}"
        for row in rows
        if not window[0] <= row.exam_date <= window[1]
    ]
    problems += summarize(f"exam date is outside the window {window[0]} to {window[1]}", outside)
    first = min(row.exam_date for row in rows)
    last = max(row.exam_date for row in rows)
    if last - first > LONGEST_EXAM_PERIOD:
        problems.append(f"exam dates run from {first} to {last}, more than a month")
    return problems


def check_times(rows):
    odd = []
    for row in rows:
        start, end = row.start_time, row.end_time
        length = timedelta(hours=end.hour - start.hour, minutes=end.minute - start.minute)
        if (
            start < EARLIEST_START
            or end > LATEST_END
            or length <= timedelta(0)
            or length > LONGEST_EXAM
        ):
            odd.append(f"{where(row)} at {start:%H:%M}-{end:%H:%M}")
    problems = summarize("exam time looks wrong", odd)
    slots = {(row.start_time, row.end_time) for row in rows}
    if len(slots) > MOST_SLOTS:
        problems.append(f"{len(slots)} different time slots, expected at most {MOST_SLOTS}")
    return problems


def check_unparsed(unparsed):
    lines = [f"page {line.page}: {line.reason}" for line in unparsed]
    return summarize(f"{len(unparsed)} lines could not be parsed", lines)


def student_id_problems(row):
    problems = []
    for bound in (row.id_from, row.id_to):
        if bound is not None and not re.fullmatch(rf"\d{{{EXAM_ID_LENGTH}}}", bound):
            problems.append(f"student ID {bound} is not {EXAM_ID_LENGTH} digits")
    both = row.id_from and row.id_to and row.id_from.isdigit() and row.id_to.isdigit()
    if both and int(row.id_from) > int(row.id_to):
        problems.append(f"range {row.id_from} to {row.id_to} runs backwards")
    for year in row.id_years:
        if not re.fullmatch(rf"\d{{{YEAR_PREFIX_LENGTH}}}", year):
            problems.append(f"year prefix {year} is not {YEAR_PREFIX_LENGTH} digits")
    return problems


def check_student_ids(rows):
    bad = []
    for row in rows:
        for problem in student_id_problems(row):
            bad.append(f"{where(row)}: {problem}")
    return summarize("student ID restriction looks wrong", bad)


def check_row_count(rows, previous_count):
    if not previous_count:
        return []
    change = abs(len(rows) - previous_count) / previous_count
    if change <= MAX_ROW_COUNT_CHANGE:
        return []
    return [f"{len(rows)} rows, but the previous version had {previous_count}"]


def checks(parsed, facts, previous_count=None):
    if not parsed.rows:
        return ["no exam rows were found"]
    return (
        check_course_ids(parsed.rows)
        + check_dates(parsed.rows, facts.term)
        + check_times(parsed.rows)
        + check_unparsed(parsed.unparsed)
        + check_student_ids(parsed.rows)
        + check_row_count(parsed.rows, previous_count)
    )
