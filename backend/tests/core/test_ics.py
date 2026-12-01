from datetime import UTC, date, datetime, time, timedelta, timezone

import pytest

from app.core.ics import (
    FIRST_LINE_BYTES,
    Event,
    build_calendar,
    escape_text,
    event_uid,
    fold,
)

NOW = datetime(2026, 12, 1, 3, 30, 15, tzinfo=UTC)


def event(**changes):
    values = {
        "key": "01417111|2026-12-14|09:00",
        "summary": "01417111 Calculus I (Midterm)",
        "day": date(2026, 12, 14),
        "start": time(9, 0),
        "end": time(11, 0),
        "location": "LH 1 - 331",
        "description": "Section 1",
    }
    return Event(**{**values, **changes})


def unfold(text):
    return text.replace("\r\n ", "")


def lines_of(text):
    return unfold(text).split("\r\n")[:-1]


def events_in(text):
    blocks = []
    current = None
    for line in lines_of(text):
        if line == "BEGIN:VEVENT":
            current = []
        elif line == "END:VEVENT":
            blocks.append(current)
            current = None
        elif current is not None:
            current.append(line)
    return blocks


def build(*events, name="Midterm exams"):
    return build_calendar(list(events), NOW, name)


def test_calendar_is_wrapped_and_declares_its_version():
    lines = lines_of(build(event()))
    assert lines[0] == "BEGIN:VCALENDAR"
    assert lines[-1] == "END:VCALENDAR"
    assert "VERSION:2.0" in lines
    assert any(line.startswith("PRODID:") for line in lines)


def test_every_line_ends_with_carriage_return_and_line_feed():
    text = build(event())
    assert text.endswith("\r\n")
    assert text.replace("\r\n", "").count("\n") == 0
    assert text.replace("\r\n", "").count("\r") == 0


def test_calendar_name_and_zone_are_set():
    lines = lines_of(build(event(), name="Midterm exams 2569/2"))
    assert "X-WR-CALNAME:Midterm exams 2569/2" in lines
    assert "X-WR-TIMEZONE:Asia/Bangkok" in lines


def test_timezone_block_is_bangkok_with_no_daylight_saving():
    lines = lines_of(build(event()))
    assert "TZID:Asia/Bangkok" in lines
    assert "TZOFFSETFROM:+0700" in lines
    assert "TZOFFSETTO:+0700" in lines
    assert not any("DAYLIGHT" in line for line in lines)


def test_event_carries_local_start_and_end_in_bangkok_time():
    block = events_in(build(event()))[0]
    assert "DTSTART;TZID=Asia/Bangkok:20261214T090000" in block
    assert "DTEND;TZID=Asia/Bangkok:20261214T110000" in block


def test_event_carries_summary_location_and_description():
    block = events_in(build(event()))[0]
    assert "SUMMARY:01417111 Calculus I (Midterm)" in block
    assert "LOCATION:LH 1 - 331" in block
    assert "DESCRIPTION:Section 1" in block


def test_empty_location_and_description_are_left_out():
    block = events_in(build(event(location="", description="")))[0]
    assert not any(line.startswith("LOCATION") for line in block)
    assert sum(line.startswith("DESCRIPTION") for line in block) == 2


def test_stamp_is_utc():
    block = events_in(build(event()))[0]
    assert "DTSTAMP:20261201T033015Z" in block


def test_stamp_is_converted_from_another_zone():
    bangkok = datetime(2026, 12, 1, 10, 30, 15, tzinfo=timezone(timedelta(hours=7)))
    text = build_calendar([event()], bangkok, "x")
    assert "DTSTAMP:20261201T033015Z" in events_in(text)[0]


def test_event_has_two_reminders():
    block = events_in(build(event()))[0]
    assert block.count("BEGIN:VALARM") == 2
    assert "TRIGGER:-P1D" in block
    assert "TRIGGER:-PT1H" in block
    assert block.count("ACTION:DISPLAY") == 2


def test_reminders_repeat_the_summary():
    block = events_in(build(event()))[0]
    alarm = block[block.index("BEGIN:VALARM") :]
    assert "DESCRIPTION:01417111 Calculus I (Midterm)" in alarm


def test_uid_is_the_same_for_the_same_key():
    first = events_in(build(event()))[0]
    second = events_in(build(event(summary="Changed title", start=time(10, 0))))[0]
    uid = next(line for line in first if line.startswith("UID:"))
    assert uid in second


def test_uid_differs_between_keys():
    assert event_uid("a") != event_uid("b")


def test_uid_has_no_characters_that_need_escaping():
    uid = event_uid("01403231|2026-12-14|09:00;x,y\\z\n")
    assert uid.endswith("@ku-exam")
    assert all(character.isalnum() or character in "@-" for character in uid)


def test_events_keep_the_order_they_were_given():
    first = event(key="a", summary="First")
    second = event(key="b", summary="Second")
    summaries = [
        next(line for line in block if line.startswith("SUMMARY:"))
        for block in events_in(build(second, first))
    ]
    assert summaries == ["SUMMARY:Second", "SUMMARY:First"]


def test_empty_list_gives_a_valid_empty_calendar():
    lines = lines_of(build())
    assert lines[0] == "BEGIN:VCALENDAR"
    assert "BEGIN:VEVENT" not in lines


def test_text_escapes_the_characters_the_format_reserves():
    assert escape_text("a,b;c\\d") == "a\\,b\\;c\\\\d"


def test_text_turns_every_kind_of_line_break_into_a_literal_newline():
    assert escape_text("one\ntwo\r\nthree\rfour") == "one\\ntwo\\nthree\\nfour"


def test_text_drops_control_characters():
    assert escape_text("a\x00b\x07c\x1fd\x7fe") == "abcde"


def test_summary_cannot_inject_another_property_or_event():
    hostile = "Exam\r\nBEGIN:VEVENT\r\nSUMMARY:Fake\r\nEND:VEVENT"
    text = build(event(summary=hostile, description=hostile, location=hostile))
    assert len(events_in(text)) == 1
    assert lines_of(text).count("BEGIN:VEVENT") == 1


def test_comma_and_semicolon_in_room_survive_the_round_trip():
    block = events_in(build(event(location="LH 1; Hall A, floor 2")))[0]
    assert "LOCATION:LH 1\\; Hall A\\, floor 2" in block


def test_short_line_is_not_folded():
    assert fold("SUMMARY:short") == "SUMMARY:short"


def test_long_ascii_line_is_folded_at_the_limit():
    line = "DESCRIPTION:" + "a" * 200
    pieces = fold(line).split("\r\n")
    assert len(pieces[0].encode()) == FIRST_LINE_BYTES
    assert all(len(piece.encode()) <= FIRST_LINE_BYTES for piece in pieces)
    assert all(piece.startswith(" ") for piece in pieces[1:])


def test_folding_never_loses_or_changes_a_character():
    line = "DESCRIPTION:" + "แคลคูลัส 1 ห้องสอบ " * 30
    assert unfold(fold(line)) == line


def test_folding_never_splits_a_thai_character():
    line = "SUMMARY:" + "กขคงจฉชซฌญ" * 40
    pieces = fold(line).split("\r\n")
    for piece in pieces:
        piece.encode("utf-8").decode("utf-8")
        assert len(piece.encode("utf-8")) <= FIRST_LINE_BYTES


def test_folding_keeps_a_four_byte_character_whole():
    line = "SUMMARY:" + "😀" * 60
    assert unfold(fold(line)) == line
    assert all(len(piece.encode()) <= FIRST_LINE_BYTES for piece in fold(line).split("\r\n"))


def test_every_line_of_a_thai_calendar_fits_in_75_bytes():
    summary = "01417111 แคลคูลัส 1 และการประยุกต์ใช้งานในวิศวกรรมศาสตร์ (สอบกลางภาค)"
    description = "กลุ่มเรียน 1\nติดต่อผู้สอนเพื่อยืนยันห้องสอบ " * 5
    text = build(event(summary=summary, description=description))
    for line in text.split("\r\n"):
        assert len(line.encode("utf-8")) <= FIRST_LINE_BYTES


def test_thai_text_survives_folding_in_a_full_calendar():
    summary = "01417111 แคลคูลัส 1 และการประยุกต์ใช้งานในวิศวกรรมศาสตร์ (สอบกลางภาค)"
    block = events_in(build(event(summary=summary)))[0]
    assert f"SUMMARY:{summary}" in block


def test_end_must_be_after_start():
    with pytest.raises(ValueError):
        build(event(start=time(11, 0), end=time(9, 0)))


def test_zero_length_event_is_rejected():
    with pytest.raises(ValueError):
        build(event(start=time(9, 0), end=time(9, 0)))


def test_two_events_with_the_same_key_are_rejected():
    with pytest.raises(ValueError):
        build(event(), event(summary="Another"))


def test_exam_late_in_the_evening_stays_on_its_own_day():
    block = events_in(build(event(start=time(20, 30), end=time(23, 45))))[0]
    assert "DTSTART;TZID=Asia/Bangkok:20261214T203000" in block
    assert "DTEND;TZID=Asia/Bangkok:20261214T234500" in block


def test_many_events_each_get_their_own_block_and_uid():
    events = [event(key=f"key-{number}") for number in range(50)]
    blocks = events_in(build(*events))
    uids = {next(line for line in block if line.startswith("UID:")) for block in blocks}
    assert len(blocks) == 50
    assert len(uids) == 50


def test_each_event_carries_a_sequence_that_grows_with_each_export():
    first = events_in(build_calendar([event()], NOW, "x"))[0]
    later = events_in(build_calendar([event()], NOW + timedelta(hours=1), "x"))[0]

    def sequence(block):
        return int(next(line for line in block if line.startswith("SEQUENCE:")).split(":")[1])

    assert sequence(later) > sequence(first)
