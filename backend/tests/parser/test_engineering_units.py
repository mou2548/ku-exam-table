from datetime import date, time

import pytest

from app.ingest.parser.engineering import (
    group_days,
    parse_engineering_table,
    read_exam_date,
    read_weekday,
)
from app.ingest.parser.models import ParseResult, UnparsedRow


@pytest.mark.parametrize(
    "text, expected",
    [
        ("12 ก.พ.70", date(2027, 2, 12)),
        ("12 ก.พ. 2570", date(2027, 2, 12)),
        ("เสาร์ 9 ม.ค.70", date(2027, 1, 9)),
        ("อังคาร 9 ม.ค.70", date(2027, 3, 9)),
        ("ศุกร์ 15 ม.ค.70", date(2027, 1, 15)),
        ("จันทร์ 15 มี.ค.70", date(2027, 3, 15)),
        ("9 ม.ค.70", None),
        ("31 ก.พ.70", None),
        ("31 เม.ย.70", None),
        ("จันทร์", None),
    ],
)
def test_read_exam_date(text, expected):
    assert read_exam_date(text) == expected


@pytest.mark.parametrize(
    "text, expected",
    [
        ("จันทร์ 15", 0),
        ("อังคาร", 1),
        ("พุธ", 2),
        ("พฤหัสบดี", 3),
        ("ศุกร์", 4),
        ("เสาร์", 5),
        ("อาทิตย์", 6),
        ("ไม่ใช่วัน", None),
    ],
)
def test_read_weekday(text, expected):
    assert read_weekday(text) == expected


def test_group_days_ignores_leading_rows_and_joins_continuations():
    slots = [(1, (time(8, 0), time(11, 0))), (2, (time(12, 0), time(15, 0)))]
    table = [
        ["ก่อนวันสอบ", "01204111", ""],
        ["เสาร์", "01204111", ""],
        ["9 ม.ค.70", "", "01204222"],
        [None, "01204333", None],
    ]
    days = group_days(table, slots)
    assert days == [
        {
            "label": "เสาร์\n9 ม.ค.70\n",
            "cells": {1: ["01204111", "01204333"], 2: ["01204222"]},
        }
    ]


def test_parse_engineering_table_without_slot_header_produces_nothing():
    result = ParseResult(rows=[], unparsed=[])
    table = [["วัน", "เช้า", "บ่าย"], ["เสาร์ 9 ม.ค.70", "01204111", ""]]
    parse_engineering_table(1, table, result)
    assert result.rows == []
    assert result.unparsed == []


def test_parse_engineering_table_records_unreadable_date_only_when_course_present():
    result = ParseResult(rows=[], unparsed=[])
    table = [
        ["วัน", "08.00 - 11.00", "12.00 - 15.00"],
        ["พุธ 9 ม.ค.70", "01204111", ""],
        ["จันทร์", "", "ไม่มีรหัส"],
    ]
    parse_engineering_table(2, table, result)
    assert result.rows == []
    assert result.unparsed == [UnparsedRow(2, ["พุธ 9 ม.ค.70", "01204111"], "date not readable")]


def test_parse_engineering_table_emits_grid_rows_for_readable_day():
    result = ParseResult(rows=[], unparsed=[])
    table = [
        ["วัน", "08.00 - 11.00", "12.00 - 15.00"],
        ["เสาร์\n9 ม.ค.70", "01204111\n01205217 *", "01208111"],
    ]
    parse_engineering_table(3, table, result)
    assert result.unparsed == []
    assert [
        (r.course_id, r.exam_date, r.start_time, r.end_time, r.room, r.dept_run, r.page)
        for r in result.rows
    ] == [
        ("01204111", date(2027, 1, 9), time(8, 0), time(11, 0), None, False, 3),
        ("01205217", date(2027, 1, 9), time(8, 0), time(11, 0), None, True, 3),
        ("01208111", date(2027, 1, 9), time(12, 0), time(15, 0), None, False, 3),
    ]
