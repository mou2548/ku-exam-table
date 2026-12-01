import re
from dataclasses import dataclass
from datetime import UTC, date, datetime, time
from hashlib import sha256

LINE_END = "\r\n"
PRODID = "-//ku-exam//exam schedule//EN"
ZONE = "Asia/Bangkok"
FIRST_LINE_BYTES = 75
FOLDED_LINE_BYTES = 74
REMINDERS = ("-P1D", "-PT1H")
CONTROL_CHARACTERS = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")

TIMEZONE = (
    "BEGIN:VTIMEZONE",
    f"TZID:{ZONE}",
    "BEGIN:STANDARD",
    "DTSTART:19700101T000000",
    "TZOFFSETFROM:+0700",
    "TZOFFSETTO:+0700",
    "TZNAME:ICT",
    "END:STANDARD",
    "END:VTIMEZONE",
)


@dataclass(frozen=True)
class Event:
    key: str
    summary: str
    day: date
    start: time
    end: time
    location: str = ""
    description: str = ""


def escape_text(value: str) -> str:
    value = CONTROL_CHARACTERS.sub("", value)
    value = value.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,")
    return value.replace("\r\n", "\\n").replace("\r", "\\n").replace("\n", "\\n")


def fold(line: str) -> str:
    pieces = []
    current = ""
    size = 0
    limit = FIRST_LINE_BYTES
    for character in line:
        width = len(character.encode("utf-8"))
        if size + width > limit:
            pieces.append(current)
            current = character
            size = width
            limit = FOLDED_LINE_BYTES
        else:
            current += character
            size += width
    pieces.append(current)
    return (LINE_END + " ").join(pieces)


def event_uid(key: str) -> str:
    return f"{sha256(key.encode('utf-8')).hexdigest()[:32]}@ku-exam"


def local_time(day: date, clock: time) -> str:
    return f"{day:%Y%m%d}T{clock:%H%M%S}"


def event_lines(event: Event, stamp: str, sequence: int) -> list[str]:
    lines = [
        "BEGIN:VEVENT",
        f"UID:{event_uid(event.key)}",
        f"DTSTAMP:{stamp}",
        f"SEQUENCE:{sequence}",
        f"DTSTART;TZID={ZONE}:{local_time(event.day, event.start)}",
        f"DTEND;TZID={ZONE}:{local_time(event.day, event.end)}",
        f"SUMMARY:{escape_text(event.summary)}",
    ]
    if event.location:
        lines.append(f"LOCATION:{escape_text(event.location)}")
    if event.description:
        lines.append(f"DESCRIPTION:{escape_text(event.description)}")
    for trigger in REMINDERS:
        lines += [
            "BEGIN:VALARM",
            "ACTION:DISPLAY",
            f"TRIGGER:{trigger}",
            f"DESCRIPTION:{escape_text(event.summary)}",
            "END:VALARM",
        ]
    lines.append("END:VEVENT")
    return lines


def check_events(events: list[Event]):
    seen = set()
    for event in events:
        if event.end <= event.start:
            raise ValueError("an event must end after it starts")
        if event.key in seen:
            raise ValueError("two events share the same key")
        seen.add(event.key)


def build_calendar(events: list[Event], now: datetime, name: str) -> str:
    check_events(events)
    stamp = now.astimezone(UTC).strftime("%Y%m%dT%H%M%SZ")
    sequence = int(now.timestamp()) // 60
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        f"PRODID:{PRODID}",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        f"X-WR-CALNAME:{escape_text(name)}",
        f"X-WR-TIMEZONE:{ZONE}",
        *TIMEZONE,
    ]
    for event in events:
        lines += event_lines(event, stamp, sequence)
    lines.append("END:VCALENDAR")
    return LINE_END.join(fold(line) for line in lines) + LINE_END
