import re

import pdfplumber

from app.ingest.parser.models import ParsedRow, ParseResult, UnparsedRow
from app.ingest.parser.registrar import COURSE_PATTERN, Slot, read_course, read_date, read_time

GRID_COURSE_PATTERN = re.compile(r"(?<!\d)" + COURSE_PATTERN.pattern + r"(?!\d)")
DATE_COLUMN = 0
MIN_SLOT_COLUMNS = 2


def slot_columns(header):
    times = [(index, read_time(cell or "")) for index, cell in enumerate(header)]
    return [(index, span) for index, span in times if span[0] is not None]


def is_grid_table(table):
    return bool(table) and len(slot_columns(table[0])) >= MIN_SLOT_COLUMNS


def cell_text(row, first_column, last_column):
    cells = row[first_column : last_column + 1]
    return "\n".join(cell for cell in cells if cell)


def read_courses(text):
    starts = [match.start() for match in GRID_COURSE_PATTERN.finditer(text)]
    for start, end in zip(starts, starts[1:] + [len(text)]):
        slot = Slot()
        read_course(slot, text[start:end])
        yield slot


def parse_grid_table(page_number, table, result):
    slots = slot_columns(table[0])
    for row in table[1:]:
        exam_date = read_date(row[DATE_COLUMN] or "")
        previous_column = DATE_COLUMN
        for column, (start_time, end_time) in slots:
            text = cell_text(row, previous_column + 1, column)
            previous_column = column
            if exam_date is None:
                if GRID_COURSE_PATTERN.search(text):
                    cells = [cell or "" for cell in row]
                    result.unparsed.append(UnparsedRow(page_number, cells, "date not readable"))
                continue
            for course in read_courses(text):
                result.rows.append(
                    ParsedRow(
                        course_id=course.course_id,
                        course_suffix=course.course_suffix,
                        sections=[],
                        id_years=[],
                        id_from=None,
                        id_to=None,
                        exam_date=exam_date,
                        start_time=start_time,
                        end_time=end_time,
                        room=None,
                        building=None,
                        part=course.part,
                        dept_run=course.dept_run,
                        online_in_room=course.online_in_room,
                        page=page_number,
                    )
                )


def parse_date_grid(path):
    result = ParseResult(rows=[], unparsed=[])
    with pdfplumber.open(path) as pdf:
        for page_number, page in enumerate(pdf.pages, start=1):
            for table in page.extract_tables():
                if is_grid_table(table):
                    parse_grid_table(page_number, table, result)
    return result
