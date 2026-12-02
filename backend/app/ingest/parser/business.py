import re
from datetime import time

import pdfplumber

from app.ingest.parser.grid import GRID_COURSE_PATTERN, MIN_SLOT_COLUMNS, grid_row, slot_columns
from app.ingest.parser.models import ParseResult, UnparsedRow
from app.ingest.parser.registrar import Slot, read_date

DATE_COLUMN = 0
MOST_SLOTS = 30
NO_HINT = None
BAD_HINT = ()
STRAY_ZERO = re.compile(r"(?<!\d)0 (1\d{6})(?!\d)")
TOKEN = re.compile(
    r"(?P<course>(?<!\d)\d{8}(?!\d))(?:\s*[-–]\s*(?P<suffix>\d{2})(?!\d))?"
    r"|(?P<hint>\(\s*(?P<h1>\d{1,2})(?:[.:](?P<m1>\d{2}))?\s*[-–]\s*"
    r"(?P<h2>\d{1,2})(?:[.:](?P<m2>\d{2}))?\s*\)?)"
    r"|(?P<comma>,)"
)


def read_hint(match):
    try:
        start = time(int(match["h1"]), int(match["m1"] or 0))
        end = time(int(match["h2"]), int(match["m2"] or 0))
    except ValueError:
        return BAD_HINT
    return (start, end) if start < end else BAD_HINT


def read_cell(text):
    found = []
    waiting = []
    after_comma = False
    for match in TOKEN.finditer(STRAY_ZERO.sub(r"0\1", text)):
        if match["course"]:
            if waiting and not after_comma:
                found += [(*course, NO_HINT) for course in waiting]
                waiting = []
            waiting.append((match["course"], match["suffix"]))
            after_comma = False
        elif match["comma"]:
            after_comma = bool(waiting)
        else:
            found += [(*course, read_hint(match)) for course in waiting]
            waiting = []
            after_comma = False
    return found + [(*course, NO_HINT) for course in waiting]


def cell_text(page, cell):
    if cell is None:
        return ""
    return page.crop(cell, strict=False).extract_text(use_text_flow=True) or ""


def course_slot(course_id, suffix):
    slot = Slot()
    slot.course_id = course_id
    slot.course_suffix = suffix
    return slot


def parse_business_table(page_number, page, table, result, seen):
    rows = [[cell_text(page, cell) for cell in row.cells] for row in table.rows]
    if not rows:
        return
    slots = slot_columns(rows[0])
    if len(slots) < MIN_SLOT_COLUMNS:
        return
    for cells in rows[1:]:
        exam_date = read_date(cells[DATE_COLUMN])
        for column, (slot_start, slot_end) in slots:
            if exam_date is None:
                if GRID_COURSE_PATTERN.search(cells[column]):
                    result.unparsed.append(UnparsedRow(page_number, cells, "date not readable"))
                continue
            for course_id, suffix, hint in read_cell(cells[column]):
                if hint == BAD_HINT:
                    result.unparsed.append(UnparsedRow(page_number, cells, "time not readable"))
                    continue
                start_time, end_time = hint or (slot_start, slot_end)
                key = (course_id, suffix, exam_date, start_time, end_time)
                if key in seen:
                    continue
                seen.add(key)
                row = grid_row(
                    page_number, exam_date, start_time, end_time, course_slot(course_id, suffix)
                )
                result.rows.append(row)


def parse_business_pdf(path):
    result = ParseResult(rows=[], unparsed=[], most_slots=MOST_SLOTS)
    seen = set()
    with pdfplumber.open(path) as pdf:
        for page_number, page in enumerate(pdf.pages, start=1):
            for table in page.find_tables():
                parse_business_table(page_number, page, table, result, seen)
    return result
