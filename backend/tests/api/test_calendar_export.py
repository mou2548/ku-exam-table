import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client


def item(**changes):
    values = {
        "key": "01417111|2026-12-14|09:00",
        "summary": "01417111 Calculus I (Midterm)",
        "exam_date": "2026-12-14",
        "start_time": "09:00",
        "end_time": "11:00",
        "location": "LH 1 - 331",
        "description": "Section 1",
    }
    return {**values, **changes}


def request(*events, **changes):
    return {"name": "Midterm exams 2569/2", "events": list(events or [item()]), **changes}


def test_returns_a_calendar_file(client):
    response = client.post("/api/ics", json=request())
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/calendar")
    assert "charset=utf-8" in response.headers["content-type"]
    assert 'attachment; filename="exam-schedule.ics"' == response.headers["content-disposition"]
    assert response.text.startswith("BEGIN:VCALENDAR\r\n")
    assert response.text.endswith("END:VCALENDAR\r\n")


def test_event_fields_reach_the_file(client):
    text = client.post("/api/ics", json=request()).text.replace("\r\n ", "")
    assert "SUMMARY:01417111 Calculus I (Midterm)" in text
    assert "DTSTART;TZID=Asia/Bangkok:20261214T090000" in text
    assert "DTEND;TZID=Asia/Bangkok:20261214T110000" in text
    assert "LOCATION:LH 1 - 331" in text
    assert "X-WR-CALNAME:Midterm exams 2569/2" in text


def test_thai_text_comes_back_intact(client):
    summary = "01417111 แคลคูลัส 1 (สอบกลางภาค)"
    response = client.post("/api/ics", json=request(item(summary=summary)))
    assert f"SUMMARY:{summary}" in response.content.decode("utf-8").replace("\r\n ", "")


def test_time_with_seconds_is_accepted(client):
    response = client.post(
        "/api/ics", json=request(item(start_time="09:00:00", end_time="11:00:00"))
    )
    assert response.status_code == 200


def test_missing_optional_fields_are_fine(client):
    body = item()
    del body["location"]
    del body["description"]
    assert client.post("/api/ics", json=request(body)).status_code == 200


def test_name_has_a_default(client):
    body = request()
    del body["name"]
    assert client.post("/api/ics", json=body).status_code == 200


@pytest.mark.parametrize(
    "body",
    [
        {"name": "x", "events": []},
        {"name": "x"},
        {"name": "", "events": [item()]},
        request(item(end_time="08:00")),
        request(item(end_time="09:00")),
        request(item(exam_date="2026-02-30")),
        request(item(exam_date="14/12/2026")),
        request(item(start_time="25:00")),
        request(item(start_time="09:00+05:00", end_time="10:00")),
        request(item(start_time="09:00+07:00", end_time="10:00+07:00")),
        request(item(summary="")),
        request(item(summary="   ")),
        request(item(summary="\u0001\u0002")),
        {"name": "\u0001", "events": [item()]},
        {"name": "  ", "events": [item()]},
        request(item(key="")),
        request(item(summary="x" * 201)),
        request(item(location="x" * 201)),
        request(item(description="x" * 1001)),
        request(item(), item(summary="Another")),
    ],
)
def test_invalid_requests_are_refused(client, body):
    response = client.post("/api/ics", json=body)
    assert response.status_code == 422
    assert response.json() == {"detail": "invalid_request"}


def test_too_many_events_are_refused(client):
    events = [item(key=f"key-{number}") for number in range(201)]
    assert client.post("/api/ics", json=request(*events)).status_code == 422


def test_two_hundred_events_are_accepted(client):
    events = [item(key=f"key-{number}") for number in range(200)]
    response = client.post("/api/ics", json=request(*events))
    assert response.status_code == 200
    assert response.text.count("BEGIN:VEVENT") == 200


def test_needs_no_login_and_no_database(client):
    assert client.post("/api/ics", json=request()).status_code == 200
