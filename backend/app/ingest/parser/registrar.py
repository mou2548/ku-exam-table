import copy
import re
from datetime import date, time

import pdfplumber

from app.ingest.parser.models import ParsedRow, ParseResult, UnparsedRow
from app.ingest.parser.sections import CellError, SectionPiece, parse_sections_cell
from app.ingest.parser.thai import base_letters

COLUMN_COUNT = 6
ROOM_COLUMN = 5
BUDDHIST_ERA_OFFSET = 543
BUDDHIST_ERA_FLOOR = 2400

THAI_MONTHS = [
    "มกราคม",
    "กุมภาพันธ์",
    "มีนาคม",
    "เมษายน",
    "พฤษภาคม",
    "มิถุนายน",
    "กรกฎาคม",
    "สิงหาคม",
    "กันยายน",
    "ตุลาคม",
    "พฤศจิกายน",
    "ธันวาคม",
]
MONTH_NUMBERS = {base_letters(name): number for number, name in enumerate(THAI_MONTHS, start=1)}

DATE_PATTERN = re.compile(r"(\d{1,2})\s+(\S+)\s+(\d{4})")
DAY_MONTH_PATTERN = re.compile(r"(\d{1,2})\s+(\S+)$")
YEAR_ONLY_PATTERN = re.compile(r"\d{4}")
TIME_PATTERN = re.compile(r"(\d{1,2})[.:](\d{2})\s*[-–]\s*(\d{1,2})[.:](\d{2})")
COURSE_PATTERN = re.compile(r"\d{8}")
SUFFIX_PATTERN = re.compile(r"\s*(?:[^\d\s(*\-–]+\s*)?[-–]\s*(\d+)")
PART_PATTERN = re.compile(r"lab|lect", re.IGNORECASE)
CONTACT_TEXT = base_letters("ติดต่อผู้สอน")


class Slot:
    def __init__(self):
        self.exam_date = None
        self.start_time = None
        self.end_time = None
        self.course_id = None
        self.course_suffix = None
        self.part = None
        self.dept_run = False
        self.online_in_room = False

    def is_complete(self):
        return None not in (self.exam_date, self.start_time, self.end_time, self.course_id)

    def key(self):
        return (
            self.exam_date,
            self.start_time,
            self.end_time,
            self.course_id,
            self.course_suffix,
            self.part,
        )


class Entry:
    def __init__(self, page_number, cells, slot, own_room):
        self.page_number = page_number
        self.cells = cells
        self.slot = slot
        self.own_room = own_room


def clean(cell):
    return " ".join((cell or "").split())


def read_date(text):
    match = DATE_PATTERN.search(text)
    if match is None:
        return None
    month = MONTH_NUMBERS.get(base_letters(match.group(2)))
    year = int(match.group(3))
    if month is None:
        return None
    if year > BUDDHIST_ERA_FLOOR:
        year -= BUDDHIST_ERA_OFFSET
    try:
        return date(year, month, int(match.group(1)))
    except ValueError:
        return None


def lacks_year(text):
    match = DAY_MONTH_PATTERN.search(text)
    return match is not None and base_letters(match.group(2)) in MONTH_NUMBERS


def join_split_dates(rows):
    for index, cells in enumerate(rows):
        if not lacks_year(cells[0]):
            continue
        for later in rows[index + 1 :]:
            if YEAR_ONLY_PATTERN.fullmatch(later[0]):
                cells[0] = f"{cells[0]} {later[0]}"
                later[0] = ""
                break
            if later[0]:
                break


def read_time(text):
    match = TIME_PATTERN.search(text)
    if match is None:
        return None, None
    try:
        start = time(int(match.group(1)), int(match.group(2)))
        end = time(int(match.group(3)), int(match.group(4)))
    except ValueError:
        return None, None
    return start, end


def read_course(slot, text):
    match = COURSE_PATTERN.search(text)
    suffix_match = SUFFIX_PATTERN.match(text[match.end() :]) if match else None
    part_match = PART_PATTERN.search(text)
    slot.course_id = match.group() if match else None
    slot.course_suffix = suffix_match.group(1) if suffix_match else None
    slot.part = part_match.group().lower() if part_match else None
    slot.online_in_room = "**" in text
    slot.dept_run = "*" in text and not slot.online_in_room


def update_slot(slot, cells):
    date_text, time_text, course_text = cells[:3]
    if date_text:
        slot.exam_date = read_date(date_text)
    if time_text:
        slot.start_time, slot.end_time = read_time(time_text)
    if course_text:
        read_course(slot, course_text)


def normalize_room(text):
    return re.sub(r"\s*-\s*", " - ", text, count=1)


def is_contact_instructor(text):
    return base_letters(text) == CONTACT_TEXT


def reject(result, entry, reason):
    result.unparsed.append(UnparsedRow(page=entry.page_number, cells=entry.cells, reason=reason))


def emit(result, entry, room):
    if not room:
        reject(result, entry, "row has no room")
        return
    if entry.own_room and entry.own_room != room:
        reject(result, entry, "row and its bracket disagree on the room")
        return
    slot = entry.slot
    if not slot.is_complete():
        reject(result, entry, "no valid date, time and course for this row")
        return
    contact = is_contact_instructor(entry.cells[3])
    try:
        if contact:
            pieces = [SectionPiece([], [], None, None)]
        else:
            pieces = parse_sections_cell(entry.cells[3])
    except CellError as error:
        reject(result, entry, str(error))
        return
    if not pieces:
        reject(result, entry, "no sections found")
        return
    for piece in pieces:
        result.rows.append(
            ParsedRow(
                course_id=slot.course_id,
                course_suffix=piece.course_suffix or slot.course_suffix,
                sections=piece.sections,
                id_years=piece.id_years,
                id_from=piece.id_from,
                id_to=piece.id_to,
                exam_date=slot.exam_date,
                start_time=slot.start_time,
                end_time=slot.end_time,
                room=room,
                building=room.split(" - ")[0],
                part=slot.part,
                dept_run=slot.dept_run,
                online_in_room=slot.online_in_room,
                page=entry.page_number,
                contact_instructor=contact,
            )
        )


def parse_table(page_number, table, slot, result):
    table_rows = [raw_row for raw_row in table if len(raw_row) == COLUMN_COUNT]
    rows = [[clean(cell) for cell in raw_row] for raw_row in table_rows]
    join_split_dates(rows)

    pending = []
    last_room = ""
    last_contact = None
    for raw_row, cells in zip(table_rows, rows):
        update_slot(slot, cells)
        merged_room = raw_row[ROOM_COLUMN] is None
        room = last_room if merged_room else normalize_room(cells[ROOM_COLUMN])
        if not merged_room:
            last_room = room
        entry = Entry(page_number, cells, copy.copy(slot), "" if merged_room else room)
        has_sections = bool(re.search(r"\d", cells[3])) or is_contact_instructor(cells[3])
        shares_room_above = bool(cells[2]) and merged_room and has_sections

        if re.fullmatch(r"\d+", cells[4]) or shares_room_above:
            group = pending + [entry]
            pending = []
            for member in group:
                if member.slot.key() != entry.slot.key():
                    reject(result, member, "row has no headcount")
                else:
                    emit(result, member, room)
            last_contact = entry if is_contact_instructor(cells[3]) else None
        elif has_sections:
            pending.append(entry)
        elif last_contact is not None and not cells[3] and room and not merged_room:
            overflow = Entry(last_contact.page_number, last_contact.cells, last_contact.slot, "")
            emit(result, overflow, room)
        elif any(char.isdigit() for cell in cells for char in cell):
            reject(result, entry, "row has no headcount")

    for entry in pending:
        reject(result, entry, "row has no headcount")


def parse_registrar_pdf(path):
    result = ParseResult(rows=[], unparsed=[])
    slot = Slot()
    with pdfplumber.open(path) as pdf:
        for page_number, page in enumerate(pdf.pages, start=1):
            for table in page.extract_tables():
                parse_table(page_number, table, slot, result)
    return result
