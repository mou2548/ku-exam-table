import re
from dataclasses import dataclass, field
from datetime import date, time, timedelta

from app.ingest.parser.registrar import BUDDHIST_ERA_OFFSET

BOUND_LENGTH = 10
YEAR_PREFIX_LENGTH = 2
EARLIEST_START = time(7, 0)
LATEST_END = time(21, 0)
LONGEST_EXAM = timedelta(hours=4)
MOST_SLOTS = 4
LONGEST_EXAM_PERIOD = timedelta(days=31)
MAX_ROW_COUNT_DROP = 0.30
MAX_FLAGGED_SHARE = 0.10
MAX_EXAMPLES = 5


@dataclass
class CheckReport:
    blocking: list[str] = field(default_factory=list)
    row_problems: dict[int, str] = field(default_factory=dict)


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


def middle_date(rows):
    dates = sorted(row.exam_date for row in rows)
    return dates[len(dates) // 2]


def date_problems(row, window, middle):
    if not window[0] <= row.exam_date <= window[1]:
        return [f"date {row.exam_date} is outside the term"]
    if abs(row.exam_date - middle) > LONGEST_EXAM_PERIOD:
        return [f"date {row.exam_date} is far from the other exams"]
    return []


def time_problems(row):
    start, end = row.start_time, row.end_time
    length = timedelta(hours=end.hour - start.hour, minutes=end.minute - start.minute)
    if (
        start < EARLIEST_START
        or end > LATEST_END
        or length <= timedelta(0)
        or length > LONGEST_EXAM
    ):
        return [f"time {start:%H:%M}-{end:%H:%M} looks wrong"]
    return []


def student_id_problems(row):
    problems = []
    for bound in (row.id_from, row.id_to):
        if bound is not None and not re.fullmatch(rf"\d{{{BOUND_LENGTH}}}", bound):
            problems.append(f"student ID {bound} is not {BOUND_LENGTH} digits")
    both = row.id_from and row.id_to and row.id_from.isdigit() and row.id_to.isdigit()
    if both and int(row.id_from) > int(row.id_to):
        problems.append(f"range {row.id_from} to {row.id_to} runs backwards")
    for year in row.id_years:
        if not re.fullmatch(rf"\d{{{YEAR_PREFIX_LENGTH}}}", year):
            problems.append(f"year prefix {year} is not {YEAR_PREFIX_LENGTH} digits")
    return problems


def row_problems(row, window, middle):
    problems = []
    if not re.fullmatch(r"\d{8}", row.course_id):
        problems.append("course ID is not 8 digits")
    problems += date_problems(row, window, middle)
    problems += time_problems(row)
    problems += student_id_problems(row)
    return problems


def blocking_problems(parsed, previous_count, flagged_count):
    rows = parsed.rows
    problems = []
    if parsed.unparsed:
        lines = [f"page {line.page}: {line.reason}" for line in parsed.unparsed]
        problems += summarize(f"{len(parsed.unparsed)} lines could not be parsed", lines)
    slots = {(row.start_time, row.end_time) for row in rows}
    most_slots = parsed.most_slots or MOST_SLOTS
    if len(slots) > most_slots:
        problems.append(f"{len(slots)} different time slots, expected at most {most_slots}")
    if flagged_count > len(rows) * MAX_FLAGGED_SHARE:
        problems.append(f"{flagged_count} of {len(rows)} rows failed their checks")
    if previous_count and len(rows) < previous_count * (1 - MAX_ROW_COUNT_DROP):
        problems.append(f"{len(rows)} rows, but the previous version had {previous_count}")
    return problems


def checks(parsed, facts, previous_count=None):
    if not parsed.rows:
        return CheckReport(blocking=["no exam rows were found"])
    window = term_window(facts.term)
    if window is None:
        return CheckReport(blocking=[f"term {facts.term} is not in the form 2569/1"])
    middle = middle_date(parsed.rows)
    flagged = {}
    for index, row in enumerate(parsed.rows):
        problems = row_problems(row, window, middle)
        if problems:
            flagged[index] = "; ".join(problems)
    blocking = blocking_problems(parsed, previous_count, len(flagged))
    return CheckReport(blocking=blocking, row_problems=flagged)
