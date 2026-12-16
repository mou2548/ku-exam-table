import time as clock
from dataclasses import replace
from datetime import date, time

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.deps import get_session
from app.api.own import MAX_OWN_EXAMS
from app.config import Settings, get_settings
from app.core.tokens import issue, owner_code
from app.db.base import Base
from app.db.models import OwnExam
from app.main import app

TOKEN_SECRET = "test-token-secret"
PEPPER = "test-owner-pepper"
MINE = owner_code("6810200000", PEPPER)
THEIRS = owner_code("6810200001", PEPPER)


def make_settings(**changes):
    values = {
        "login_enabled": True,
        "myku_app_key": SecretStr("test-app-key-value"),
        "myku_public_key": "",
        "myku_login_url": "https://myku.test/login",
        "academic_year": 2569,
        "semester": 2,
        "token_secret": SecretStr(TOKEN_SECRET),
        "owner_pepper": SecretStr(PEPPER),
    }
    return Settings(**{**values, **changes})


def bearer(owner=MINE, issued_at=None):
    token = issue(owner, TOKEN_SECRET, issued_at or clock.time())
    return {"Authorization": f"Bearer {token}"}


def exam(**changes):
    values = {
        "term": "2569/2",
        "exam_type": "final",
        "title": "Statistics",
        "code": "01422111",
        "exam_date": "2026-12-14",
        "start_time": "09:00",
        "end_time": "11:00",
        "room": "LH 1 - 331",
        "note": "bring a calculator",
        "course_id": None,
        "course_suffix": None,
        "sections": [],
        "part": None,
    }
    return {**values, **changes}


@pytest.fixture
def engine():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    return engine


@pytest.fixture
def client(engine):
    def session_for_request():
        with Session(engine) as session:
            yield session

    app.dependency_overrides[get_settings] = lambda: make_settings()
    app.dependency_overrides[get_session] = session_for_request
    yield TestClient(app)
    app.dependency_overrides.clear()


def put(client, exam_id, body=None, headers=None):
    return client.put(
        f"/api/own/{exam_id}", json=body or exam(), headers=headers if headers else bearer()
    )


def test_a_saved_exam_is_listed(client):
    response = put(client, "exam-0001")
    assert response.status_code == 200
    expected = {"id": "exam-0001", **exam()}
    assert response.json() == expected
    listed = client.get("/api/own", headers=bearer())
    assert listed.status_code == 200
    assert listed.json() == {"exams": [expected]}


def test_a_new_account_has_no_exams(client):
    assert client.get("/api/own", headers=bearer()).json() == {"exams": []}


def test_saving_the_same_id_again_updates_it(client):
    put(client, "exam-0001")
    changed = exam(title="Statistics II", room="LH 2", course_id="01422111", course_suffix="68")
    response = put(client, "exam-0001", changed)
    assert response.json() == {"id": "exam-0001", **changed}
    assert client.get("/api/own", headers=bearer()).json()["exams"] == [
        {"id": "exam-0001", **changed}
    ]


def test_seconds_are_accepted_and_dropped(client):
    body = exam(start_time="09:00:00", end_time="11:30:45")
    response = put(client, "exam-0001", body)
    assert (response.json()["start_time"], response.json()["end_time"]) == ("09:00", "11:30")


def test_optional_text_fields_default_to_empty(client):
    body = {key: exam()[key] for key in ("term", "exam_type", "title", "exam_date")}
    body.update(start_time="09:00", end_time="10:00")
    stored = put(client, "exam-0001", body).json()
    assert (stored["code"], stored["room"], stored["note"]) == ("", "", "")
    assert (stored["course_id"], stored["course_suffix"], stored["sections"]) == (None, None, [])
    assert stored["part"] is None


def test_a_linked_exam_keeps_whether_it_is_the_lecture_or_the_lab_exam(client):
    for part in ("lect", "lab", None):
        body = exam(course_id="01401114", sections=["1", "11"], part=part)
        assert put(client, "exam-0001", body).json()["part"] == part
        assert client.get("/api/own", headers=bearer()).json()["exams"][0]["part"] == part


def test_the_sections_of_a_linked_course_are_kept_in_order_without_repeats(client):
    body = exam(course_id="01422111", course_suffix="68", sections=["11", "1", "11"])
    assert put(client, "exam-0001", body).json()["sections"] == ["1", "11"]
    assert client.get("/api/own", headers=bearer()).json()["exams"][0]["sections"] == ["1", "11"]


def test_changing_the_course_can_clear_the_sections(client):
    put(client, "exam-0001", exam(course_id="01422111", sections=["2"]))
    assert put(client, "exam-0001", exam()).json()["sections"] == []


def test_the_list_is_ordered_by_date_then_start_then_id(client):
    put(client, "exam-0003", exam(exam_date="2026-12-15"))
    put(client, "exam-0002", exam(exam_date="2026-12-14", start_time="12:00", end_time="14:00"))
    put(client, "exam-0005", exam(exam_date="2026-12-14"))
    put(client, "exam-0004", exam(exam_date="2026-12-14"))
    listed = client.get("/api/own", headers=bearer()).json()["exams"]
    assert [item["id"] for item in listed] == ["exam-0004", "exam-0005", "exam-0002", "exam-0003"]


def test_the_id_in_the_path_wins_over_one_in_the_body(client):
    response = put(client, "exam-0001", {**exam(), "id": "exam-9999"})
    assert response.json()["id"] == "exam-0001"


@pytest.mark.parametrize(
    "changes",
    [
        {"term": "2569-2"},
        {"term": "25692"},
        {"term": "2569/22"},
        {"exam_type": "quiz"},
        {"exam_type": "Final"},
        {"title": ""},
        {"title": "   "},
        {"title": "\u200b\u200b"},
        {"title": "x" * 81},
        {"code": "x" * 21},
        {"room": "x" * 41},
        {"note": "x" * 201},
        {"exam_date": "2026-13-01"},
        {"exam_date": "tomorrow"},
        {"start_time": "9"},
        {"start_time": "25:00"},
        {"start_time": "09:00+07:00"},
        {"start_time": 3600},
        {"end_time": "09:00"},
        {"end_time": "08:00"},
        {"end_time": "09:00:30", "start_time": "09:00:10"},
        {"course_id": "1234567"},
        {"course_id": "abcdefgh"},
        {"course_id": "012345678"},
        {"course_suffix": "68"},
        {"course_id": "01422111", "course_suffix": ""},
        {"course_id": "01422111", "course_suffix": "12345"},
        {"sections": ["1"]},
        {"course_id": "01422111", "sections": ["A1"]},
        {"course_id": "01422111", "sections": [""]},
        {"course_id": "01422111", "sections": ["12345"]},
        {"course_id": "01422111", "sections": [1]},
        {"course_id": "01422111", "sections": "1"},
        {"course_id": "01422111", "sections": ["1", "2", "3", "4", "5"]},
        {"part": "lect"},
        {"course_id": "01422111", "part": "lecture"},
        {"course_id": "01422111", "part": "LAB"},
        {"course_id": "01422111", "part": ""},
    ],
)
def test_invalid_bodies_are_422(client, changes):
    response = put(client, "exam-0001", exam(**changes))
    assert response.status_code == 422
    assert response.json() == {"detail": "invalid_request"}
    assert client.get("/api/own", headers=bearer()).json() == {"exams": []}


@pytest.mark.parametrize("exam_id", ["short", "x" * 65, "has space1", "under_score", "สวัสดีครับ"])
def test_invalid_ids_are_422(client, exam_id):
    response = put(client, exam_id)
    assert response.status_code == 422
    assert response.json() == {"detail": "invalid_request"}


def test_the_id_may_be_a_uuid(client):
    assert put(client, "3f2b8c1e-5d4a-4e7b-9c10-0a1b2c3d4e5f").status_code == 200


def test_a_missing_field_is_422(client):
    body = exam()
    del body["title"]
    assert put(client, "exam-0001", body).status_code == 422


def test_deleting_one_exam(client):
    put(client, "exam-0001")
    put(client, "exam-0002")
    response = client.delete("/api/own/exam-0001", headers=bearer())
    assert response.status_code == 204
    assert response.content == b""
    assert [item["id"] for item in client.get("/api/own", headers=bearer()).json()["exams"]] == [
        "exam-0002"
    ]


def test_deleting_an_absent_exam_is_still_204(client):
    assert client.delete("/api/own/exam-0001", headers=bearer()).status_code == 204
    put(client, "exam-0001")
    assert client.delete("/api/own/exam-0001", headers=bearer()).status_code == 204
    assert client.delete("/api/own/exam-0001", headers=bearer()).status_code == 204


def test_deleting_by_term_removes_only_that_term(client):
    put(client, "exam-0001", exam(term="2569/2"))
    put(client, "exam-0002", exam(term="2569/1"))
    put(client, "exam-0003", exam(term="2569/2"))
    response = client.delete("/api/own", params={"term": "2569/2"}, headers=bearer())
    assert response.status_code == 204
    listed = client.get("/api/own", headers=bearer()).json()["exams"]
    assert [item["id"] for item in listed] == ["exam-0002"]


@pytest.mark.parametrize("params", [{}, {"term": "2569"}, {"term": "2569/2 "}, {"term": ""}])
def test_deleting_by_term_needs_a_valid_term(client, params):
    put(client, "exam-0001")
    response = client.delete("/api/own", params=params, headers=bearer())
    assert response.status_code == 422
    assert len(client.get("/api/own", headers=bearer()).json()["exams"]) == 1


def test_owners_cannot_see_each_other(client):
    put(client, "exam-0001", exam(title="mine"), bearer(MINE))
    put(client, "exam-0002", exam(title="theirs"), bearer(THEIRS))
    mine = client.get("/api/own", headers=bearer(MINE)).json()["exams"]
    theirs = client.get("/api/own", headers=bearer(THEIRS)).json()["exams"]
    assert [item["title"] for item in mine] == ["mine"]
    assert [item["title"] for item in theirs] == ["theirs"]


def test_putting_another_owners_id_makes_a_separate_row(client, engine):
    put(client, "exam-0001", exam(title="mine"), bearer(MINE))
    put(client, "exam-0001", exam(title="theirs"), bearer(THEIRS))
    assert client.get("/api/own", headers=bearer(MINE)).json()["exams"][0]["title"] == "mine"
    with Session(engine) as session:
        assert session.scalar(select(func.count()).select_from(OwnExam)) == 2


def test_deleting_never_touches_another_owner(client):
    put(client, "exam-0001", exam(term="2569/2"), bearer(MINE))
    put(client, "exam-0001", exam(term="2569/2"), bearer(THEIRS))
    client.delete("/api/own/exam-0001", headers=bearer(THEIRS))
    client.delete("/api/own", params={"term": "2569/2"}, headers=bearer(THEIRS))
    assert len(client.get("/api/own", headers=bearer(MINE)).json()["exams"]) == 1


def test_the_two_hundred_first_exam_is_refused(client, engine):
    with Session(engine) as session:
        for number in range(MAX_OWN_EXAMS):
            session.add(
                OwnExam(
                    owner=MINE,
                    id=f"exam-{number:04d}",
                    term="2569/2",
                    exam_type="final",
                    title="Filler",
                    code="",
                    exam_date=date(2026, 12, 14),
                    start_time=time(9, 0),
                    end_time=time(11, 0),
                    room="",
                    note="",
                )
            )
        session.commit()
    refused = put(client, "exam-9999")
    assert refused.status_code == 422
    assert refused.json() == {"detail": "too_many"}
    assert put(client, "exam-0007", exam(title="changed")).status_code == 200
    assert put(client, "exam-9999", exam(), bearer(THEIRS)).status_code == 200
    client.delete("/api/own/exam-0000", headers=bearer())
    assert put(client, "exam-9999").status_code == 200


def requests(client):
    return [
        lambda headers: client.get("/api/own", headers=headers),
        lambda headers: client.put("/api/own/exam-0001", json=exam(), headers=headers),
        lambda headers: client.delete("/api/own/exam-0001", headers=headers),
        lambda headers: client.delete("/api/own", params={"term": "2569/2"}, headers=headers),
    ]


def bad_headers():
    good = bearer()["Authorization"]
    return [
        {},
        {"Authorization": ""},
        {"Authorization": "Bearer"},
        {"Authorization": "Bearer garbage"},
        {"Authorization": good.removeprefix("Bearer ")},
        {"Authorization": "Basic " + good.removeprefix("Bearer ")},
        {"Authorization": good[:-2] + "xx"},
        bearer(issued_at=clock.time() - 1801),
        {"Authorization": "Bearer " + issue(MINE, "another-secret", clock.time())},
    ]


def test_every_endpoint_answers_401_without_a_good_token(client):
    for send in requests(client):
        for headers in bad_headers():
            response = send(headers)
            assert response.status_code == 401
            assert response.json() == {"detail": "invalid_token"}


def test_a_rejected_token_changes_nothing(client, engine):
    put(client, "exam-0001")
    client.delete("/api/own/exam-0001", headers={})
    client.delete("/api/own", params={"term": "2569/2"}, headers={})
    with Session(engine) as session:
        assert session.scalar(select(func.count()).select_from(OwnExam)) == 1


@pytest.mark.parametrize("missing", ["token_secret", "owner_pepper"])
def test_missing_secrets_answer_503_login_disabled(client, missing):
    app.dependency_overrides[get_settings] = lambda: replace(
        make_settings(), **{missing: SecretStr("")}
    )
    for send in requests(client):
        response = send(bearer())
        assert response.status_code == 503
        assert response.json() == {"detail": "login_disabled"}


def test_the_owner_code_is_never_echoed(client):
    put(client, "exam-0001")
    texts = [
        client.get("/api/own", headers=bearer()).text,
        put(client, "exam-0001").text,
    ]
    assert all(MINE not in text for text in texts)


@pytest.mark.parametrize("field", ["title", "code", "room", "note"])
def test_control_characters_are_refused(client, field):
    assert put(client, "exam-0001", exam(**{field: "a\x00b"})).status_code == 422


def test_a_note_may_have_line_breaks(client):
    assert put(client, "exam-0001", exam(note="bring\ncalculator")).status_code == 200


def test_api_answers_are_never_cached(client):
    assert client.get("/api/own", headers=bearer()).headers["cache-control"] == "no-store"
