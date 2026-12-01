import re
from datetime import date

import pdfplumber

from app.ingest.parser.grid import (
    GRID_COURSE_PATTERN,
    MIN_SLOT_COLUMNS,
    grid_row,
    read_courses,
    slot_columns,
)
from app.ingest.parser.models import ParseResult, UnparsedRow
from app.ingest.parser.registrar import BUDDHIST_ERA_OFFSET
from app.ingest.parser.thai import base_letters

DATE_COLUMN = 0
WEEKDAYS = {
    base_letters(name): index
    for index, name in enumerate(["จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์", "อาทิตย์"])
}
MONTH_ABBREVIATIONS = [
    "ม.ค.",
    "ก.พ.",
    "มี.ค.",
    "เม.ย.",
    "พ.ค.",
    "มิ.ย.",
    "ก.ค.",
    "ส.ค.",
    "ก.ย.",
    "ต.ค.",
    "พ.ย.",
    "ธ.ค.",
]
MONTH_CANDIDATES = {}
for number, abbreviation in enumerate(MONTH_ABBREVIATIONS, start=1):
    MONTH_CANDIDATES.setdefault(base_letters(abbreviation), []).append(number)
DATE_PATTERN = re.compile(
    r"(\d{1,2})(" + "|".join(re.escape(name) for name in MONTH_CANDIDATES) + r")(\d{2,4})"
)


def compact(text):
    return re.sub(r"\s+", "", base_letters(text))


def read_weekday(text):
    return next((index for name, index in WEEKDAYS.items() if name in compact(text)), None)


def read_exam_date(text):
    match = DATE_PATTERN.search(compact(text))
    if match is None:
        return None
    day, year = int(match.group(1)), int(match.group(3))
    if year < 100:
        year += 2500
    candidates = []
    for month in MONTH_CANDIDATES[match.group(2)]:
        try:
            candidates.append(date(year - BUDDHIST_ERA_OFFSET, month, day))
        except ValueError:
            continue
    if len(candidates) == 1:
        return candidates[0]
    on_weekday = [day for day in candidates if day.weekday() == read_weekday(text)]
    return on_weekday[0] if len(on_weekday) == 1 else None


def group_days(table, slots):
    days = []
    for row in table:
        label = row[DATE_COLUMN] or ""
        if read_weekday(label) is not None:
            days.append({"label": label, "cells": {column: [] for column, _ in slots}})
        elif days:
            days[-1]["label"] += "\n" + label
        if days:
            for column, _ in slots:
                if row[column]:
                    days[-1]["cells"][column].append(row[column])
    return days


def parse_engineering_table(page_number, table, result):
    header_index = next(
        (i for i, row in enumerate(table) if len(slot_columns(row)) >= MIN_SLOT_COLUMNS), None
    )
    if header_index is None:
        return
    slots = slot_columns(table[header_index])
    for day in group_days(table[header_index + 1 :], slots):
        exam_date = read_exam_date(day["label"])
        for column, (start_time, end_time) in slots:
            text = "\n".join(day["cells"][column])
            if exam_date is None:
                if GRID_COURSE_PATTERN.search(text):
                    cells = [day["label"], text]
                    result.unparsed.append(UnparsedRow(page_number, cells, "date not readable"))
                continue
            for course in read_courses(text):
                result.rows.append(grid_row(page_number, exam_date, start_time, end_time, course))


def parse_engineering_pdf(path):
    result = ParseResult(rows=[], unparsed=[])
    with pdfplumber.open(path) as pdf:
        for page_number, page in enumerate(pdf.pages, start=1):
            for table in page.extract_tables():
                parse_engineering_table(page_number, table, result)
    return result
