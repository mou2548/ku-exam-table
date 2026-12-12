import asyncio

import httpx
import pytest
from pydantic import SecretStr

from app.myku.client import MyKUAuthError, MyKUError, fetch_class_schedule
from app.myku.models import ClassEntry, MyKUPayloadError, parse_class_entries

TOKEN = "test-access-token-value"
APP_KEY = "test-app-key-value"

SAMPLE_PAYLOAD = {
    "cache": True,
    "code": "success",
    "results": [
        {
            "peroid_date": "23/11/2569-12/03/2570",
            "course": [
                {
                    "day_w": "MON ",
                    "day_w_c": "1000000",
                    "room_name_en": "LH4-506",
                    "room_name_th": "LH4-506",
                    "section_code": "1",
                    "section_type_en": "Lecture",
                    "section_type_th": "lecture",
                    "subject_code": "01355304-67",
                    "subject_name_en": "English for Travel",
                    "subject_name_th": "English for Travel",
                    "teacher_name": "Teacher One",
                    "time_from": "9:00",
                    "time_to": "12:00",
                    "time_start": 540,
                },
                {
                    "day_w": "TUE ",
                    "section_code": "11",
                    "section_type_en": "Laboratory",
                    "subject_code": "01204421-65",
                    "time_from": "12:30",
                    "time_to": "15:30",
                    "room_name_en": "Contact Teacher",
                },
            ],
        }
    ],
}


def run_fetch(handler):
    async def go():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            return await fetch_class_schedule(
                client, SecretStr(TOKEN), SecretStr(APP_KEY), "123456", 2569, 2
            )

    return asyncio.run(go())


def test_entries_are_parsed():
    entries = parse_class_entries(SAMPLE_PAYLOAD)
    assert [(e.course_id, e.course_suffix, e.section_code, e.day) for e in entries] == [
        ("01355304", "67", "1", "MON"),
        ("01204421", "65", "11", "TUE"),
    ]


def test_subject_code_without_suffix():
    entry = ClassEntry(
        subject_code="01417116",
        section_code="1",
        section_type_en="Lecture",
        day_w="WED ",
        time_from="9:00",
        time_to="12:00",
    )
    assert (entry.course_id, entry.course_suffix) == ("01417116", None)


def test_bad_subject_code_is_rejected():
    entry = ClassEntry(
        subject_code="ABC",
        section_code="1",
        section_type_en="Lecture",
        day_w="WED ",
        time_from="9:00",
        time_to="12:00",
    )
    with pytest.raises(MyKUPayloadError):
        entry.split_subject_code()


def test_a_course_that_cannot_be_read_is_skipped_not_fatal():
    good = SAMPLE_PAYLOAD["results"][0]["course"][1]
    payload = {
        "code": "success",
        "results": [
            {"course": [{**good, "subject_code": "ACT001"}, {**good, "time_from": None}, good]}
        ],
    }
    assert [entry.course_id for entry in parse_class_entries(payload)] == ["01204421"]


def test_failure_payload_is_rejected():
    with pytest.raises(MyKUPayloadError):
        parse_class_entries({"code": "error", "results": []})


def test_request_carries_the_expected_headers_and_params():
    seen = {}

    def handler(request):
        seen["headers"] = request.headers
        seen["params"] = dict(request.url.params)
        return httpx.Response(200, json=SAMPLE_PAYLOAD)

    entries = run_fetch(handler)
    assert len(entries) == 2
    assert seen["headers"]["x-access-token"] == TOKEN
    assert seen["headers"]["app-key"] == APP_KEY
    assert seen["params"] == {"academicYear": "2569", "semester": "2", "stdId": "123456"}


@pytest.mark.parametrize("status", [401, 403])
def test_rejected_token_raises_auth_error(status):
    with pytest.raises(MyKUAuthError):
        run_fetch(lambda request: httpx.Response(status, json={"message": TOKEN}))


def test_errors_never_contain_the_token_or_the_body():
    with pytest.raises(MyKUError) as caught:
        run_fetch(lambda request: httpx.Response(500, text=f"boom {TOKEN} {APP_KEY}"))
    assert TOKEN not in str(caught.value)
    assert APP_KEY not in str(caught.value)


def test_a_period_that_is_not_an_object_is_a_payload_error():
    with pytest.raises(MyKUPayloadError):
        parse_class_entries({"code": "success", "results": ["text"]})
