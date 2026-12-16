import time as clock
from dataclasses import replace
from datetime import date, time
from itertools import count

import httpx
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api import student
from app.api.deps import get_http_client, get_session
from app.config import Settings, get_settings
from app.core.tokens import owner_code, verify
from app.db.base import Base
from app.db.models import Document, ExamRow
from app.main import app

USERNAME = "b6810200000"
PASSWORD = "correct horse battery staple"
STUDENT_CODE = "6810200000"
hashes = count(1)

PUBLIC_PEM = (
    rsa.generate_private_key(public_exponent=65537, key_size=2048)
    .public_key()
    .public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo)
    .decode()
)


def login_payload(campus_code="B"):
    return {
        "code": "success",
        "accesstoken": "access-token-value",
        "renewtoken": "renew-token-value",
        "user": {
            "idCode": STUDENT_CODE,
            "student": {"stdId": "123456", "stdCode": STUDENT_CODE, "campusCode": campus_code},
        },
    }


def class_item(subject_code, section="1", kind="Lecture", name="A course"):
    return {
        "day_w": "MON ",
        "section_code": section,
        "section_type_en": kind,
        "subject_code": subject_code,
        "subject_name_en": name,
        "subject_name_th": name,
        "time_from": "9:00",
        "time_to": "12:00",
    }


def schedule_payload(*items):
    return {"code": "success", "results": [{"course": list(items)}]}


def make_settings(login_enabled=True):
    return Settings(
        login_enabled=login_enabled,
        myku_app_key=SecretStr("test-app-key-value"),
        myku_public_key=PUBLIC_PEM,
        myku_login_url="https://myku.test/login",
        academic_year=2569,
        semester=1,
        token_secret=SecretStr("test-token-secret"),
        owner_pepper=SecretStr("test-owner-pepper"),
    )


@pytest.fixture
def engine():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    return engine


@pytest.fixture
def database(engine):
    def add_document(rows=(), **changes):
        values = {
            "url": "https://registrar.test/exam.pdf",
            "publisher": "registrar",
            "campus": "bangkhen",
            "term": "2569/1",
            "exam_type": "midterm",
            "is_draft": False,
            "status": "published",
        }
        values.update(changes)
        values.setdefault("sha256", f"{next(hashes):064d}")
        with Session(engine) as session:
            document = Document(**values)
            session.add(document)
            session.flush()
            for row in rows:
                session.add(ExamRow(document_id=document.id, **row))
            session.commit()
            return document.id

    return add_document


def make_row(**fields):
    values = {
        "course_id": "01419211",
        "course_suffix": None,
        "sections": [],
        "id_years": [],
        "id_from": None,
        "id_to": None,
        "exam_date": date(2026, 8, 18),
        "start_time": time(9, 0),
        "end_time": time(11, 0),
        "room": "LH 1 - 331",
        "building": None,
        "part": None,
        "dept_run": False,
        "online_in_room": False,
        "contact_instructor": False,
        "page": 1,
    }
    values.update(fields)
    return values


@pytest.fixture(autouse=True)
def no_retry_wait(monkeypatch):
    monkeypatch.setattr(student, "RETRY_DELAY_SECONDS", 0)


def one_after_another(answers, calls):
    answers = answers if isinstance(answers, list) else [answers]

    def answer():
        calls.append(1)
        return answers[min(len(calls), len(answers)) - 1]

    return answer


@pytest.fixture
def api(engine):
    def build(
        classes=(),
        login_response=None,
        login_enabled=True,
        campus_code="B",
        schedule_response=None,
        login_calls=None,
        schedule_calls=None,
    ):
        login_answer = one_after_another(
            login_response or httpx.Response(200, json=login_payload(campus_code)),
            login_calls if login_calls is not None else [],
        )
        schedule_answer = one_after_another(
            schedule_response or httpx.Response(200, json=schedule_payload(*classes)),
            schedule_calls if schedule_calls is not None else [],
        )

        def handler(request):
            return login_answer() if request.url.path == "/login" else schedule_answer()

        http_client = httpx.AsyncClient(transport=httpx.MockTransport(handler))

        def session_for_request():
            with Session(engine) as session:
                yield session

        app.dependency_overrides[get_settings] = lambda: make_settings(login_enabled)
        app.dependency_overrides[get_http_client] = lambda: http_client
        app.dependency_overrides[get_session] = session_for_request
        return TestClient(app)

    yield build
    app.dependency_overrides.clear()


def post(client):
    return client.post("/api/exams", json={"username": USERNAME, "password": PASSWORD})


def test_returns_the_exam_with_room_date_and_time(api, database):
    database([make_row()])
    body = post(api([class_item("01419211-67", name="Calculus")])).json()
    assert body["student_code"] == STUDENT_CODE
    assert body["term"] == "2569/1"
    exam = body["exams"][0]
    assert exam["course_id"] == "01419211"
    assert exam["name_en"] == "Calculus"
    assert exam["exam_type"] == "midterm"
    assert exam["exam_date"] == "2026-08-18"
    assert (exam["start_time"], exam["end_time"]) == ("09:00:00", "11:00:00")
    assert exam["room"] == "LH 1 - 331"
    assert exam["check_again"] is False
    assert body["missing"] == []


def test_midterm_and_final_are_both_returned(api, database):
    database([make_row(room="M")], exam_type="midterm", sha256="1" * 64)
    database([make_row(room="F", exam_date=date(2026, 10, 20))], exam_type="final", sha256="2" * 64)
    exams = post(api([class_item("01419211-67")])).json()["exams"]
    assert [(exam["exam_type"], exam["room"]) for exam in exams] == [
        ("midterm", "M"),
        ("final", "F"),
    ]


def test_only_this_students_rows_are_returned(api, database):
    database(
        [
            make_row(sections=[1], room="mine"),
            make_row(sections=[2], room="other section"),
            make_row(id_from="6900000000", id_to="6999999999", room="other years"),
        ]
    )
    exams = post(api([class_item("01419211-67", section="1")])).json()["exams"]
    assert [exam["room"] for exam in exams] == ["mine"]


def test_rows_from_the_registrar_and_engineering_documents_are_combined(api, database):
    database([make_row()], sha256="1" * 64)
    database(
        [make_row(course_id="01204111", room="ENG 1")],
        publisher="eng",
        sha256="2" * 64,
    )
    classes = [class_item("01419211-67"), class_item("01204111-67")]
    exams = post(api(classes)).json()["exams"]
    assert sorted(exam["course_id"] for exam in exams) == ["01204111", "01419211"]


def test_every_published_version_is_returned_and_the_newest_is_marked_latest(api, database):
    older = database([make_row(room="old")], sha256="1" * 64)
    newer = database([make_row(room="new")], sha256="2" * 64)
    body = post(api([class_item("01419211-67")])).json()
    rooms = {exam["document_id"]: exam["room"] for exam in body["exams"]}
    assert rooms == {older: "old", newer: "new"}
    latest = {document["id"]: document["is_latest"] for document in body["documents"]}
    assert latest == {older: False, newer: True}


def test_the_newest_version_is_decided_per_publisher_and_exam_type(api, database):
    registrar_old = database([make_row()], sha256="1" * 64)
    registrar_new = database([make_row()], sha256="2" * 64)
    eng = database([make_row(course_id="01204111")], publisher="eng", sha256="3" * 64)
    final = database([make_row()], exam_type="final", sha256="4" * 64)
    body = post(api([class_item("01419211-67"), class_item("01204111-67")])).json()
    latest = {document["id"]: document["is_latest"] for document in body["documents"]}
    assert latest == {registrar_old: False, registrar_new: True, eng: True, final: True}


def test_a_course_missing_from_one_version_is_listed_missing_for_that_version_only(api, database):
    older = database([make_row(course_id="01355304")], sha256="1" * 64)
    newer = database([make_row()], sha256="2" * 64)
    body = post(api([class_item("01419211-67")])).json()
    assert [(item["document_id"], item["course_id"]) for item in body["missing"]] == [
        (older, "01419211")
    ]
    assert [exam["document_id"] for exam in body["exams"]] == [newer]


def test_a_flagged_row_only_affects_the_version_that_has_it(api, database):
    flagged = database([make_row(problem="id bound is not 10 digits")], sha256="1" * 64)
    clean = database([make_row()], sha256="2" * 64)
    body = post(api([class_item("01419211-67")])).json()
    assert [(item["document_id"], item["needs_check"]) for item in body["missing"]] == [
        (flagged, True)
    ]
    assert [exam["document_id"] for exam in body["exams"]] == [clean]


def test_only_the_five_newest_versions_of_a_publisher_are_returned(api, database):
    ids = [
        database([make_row(room=f"room {number}")], sha256=str(number) * 64) for number in range(7)
    ]
    body = post(api([class_item("01419211-67")])).json()
    assert sorted(document["id"] for document in body["documents"]) == sorted(ids[2:])
    assert len(body["exams"]) == 5


def test_a_quarantined_version_is_never_used(api, database):
    database([make_row(room="published")], sha256="1" * 64)
    database([make_row(room="quarantined")], status="quarantined", sha256="2" * 64)
    exams = post(api([class_item("01419211-67")])).json()["exams"]
    assert [exam["room"] for exam in exams] == ["published"]


def test_other_terms_and_campuses_are_not_used(api, database):
    database([make_row(room="last term")], term="2568/2", sha256="1" * 64)
    database([make_row(room="other campus")], campus="kamphaengsaen", sha256="2" * 64)
    body = post(api([class_item("01419211-67")])).json()
    assert body["exams"] == []
    assert body["documents"] == []


def test_no_published_document_gives_an_empty_answer_not_an_error(api):
    response = post(api([class_item("01419211-67")]))
    assert response.status_code == 200
    body = response.json()
    assert body["exams"] == []
    assert body["missing"] == []
    assert body["documents"] == []


def test_a_campus_without_documents_gets_an_empty_answer(api, database):
    database([make_row()])
    body = post(api([class_item("01419211-67")], campus_code="K")).json()
    assert body["exams"] == []
    assert body["documents"] == []


def test_a_course_without_an_exam_is_listed_as_missing_for_that_exam_type(api, database):
    database([make_row()], exam_type="midterm", sha256="1" * 64)
    database([make_row(course_id="01355304")], exam_type="final", sha256="2" * 64)
    body = post(api([class_item("01419211-67"), class_item("01355304-67")])).json()
    missing = [(item["exam_type"], item["course_id"]) for item in body["missing"]]
    assert missing == [("midterm", "01355304"), ("final", "01419211")]


def test_overlapping_rooms_are_both_returned_and_flagged(api, database):
    database(
        [
            make_row(sections=[2], id_years=["68"], room="LH 4 - 1002"),
            make_row(
                sections=[2],
                id_years=["68"],
                id_from="6810100482",
                id_to="6810405241",
                room="LH 4 - 505",
            ),
        ]
    )
    exams = post(api([class_item("01419211-67", section="2")])).json()["exams"]
    assert sorted(exam["room"] for exam in exams) == ["LH 4 - 1002", "LH 4 - 505"]
    assert all(exam["check_again"] for exam in exams)


def test_a_broken_id_range_shows_the_course_as_missing_not_a_wrong_room(api, database):
    database([make_row(id_from="681020000", id_to="6811003423")])
    body = post(api([class_item("01419211-67")])).json()
    assert body["exams"] == []
    assert [item["course_id"] for item in body["missing"]] == ["01419211"]


def test_exam_without_a_room_keeps_its_flags(api, database):
    database([make_row(room=None, dept_run=True, contact_instructor=True)])
    exam = post(api([class_item("01419211-67")])).json()["exams"][0]
    assert exam["room"] is None
    assert exam["dept_run"] is True
    assert exam["contact_instructor"] is True


def test_the_documents_used_are_listed_without_any_draft_flag(api, database):
    document_id = database([make_row()], is_draft=True, version_label="_2")
    document = post(api([class_item("01419211-67")])).json()["documents"][0]
    assert document["id"] == document_id
    assert "is_draft" not in document
    assert document["version_label"] == "_2"
    assert document["publisher"] == "registrar"


def test_response_never_contains_tokens_or_password(api, database):
    database([make_row()])
    text = post(api([class_item("01419211-67")])).text
    for secret in ("access-token-value", "renew-token-value", PASSWORD, USERNAME):
        assert secret not in text


def test_wrong_password_is_401(api):
    client = api(login_response=httpx.Response(401, json={"message": "bad"}))
    response = post(client)
    assert response.status_code == 401
    assert response.json() == {"detail": "invalid_credentials"}


def test_myku_down_is_502_after_three_tries(api):
    calls = []
    response = post(api(login_response=httpx.Response(500, text="boom"), login_calls=calls))
    assert response.status_code == 502
    assert len(calls) == 3


def test_a_login_that_fails_twice_then_works_gets_the_exams(api):
    calls = []
    failing = httpx.Response(500, json={"code": "error", "message": "x"})
    working = httpx.Response(200, json=login_payload())
    response = post(api(login_response=[failing, failing, working], login_calls=calls))
    assert response.status_code == 200
    assert len(calls) == 3


def test_a_login_that_works_is_not_repeated(api):
    calls = []
    assert post(api(login_calls=calls)).status_code == 200
    assert len(calls) == 1


def test_a_wrong_password_is_not_retried(api):
    calls = []
    response = post(
        api(login_response=httpx.Response(401, json={"message": "bad"}), login_calls=calls)
    )
    assert response.status_code == 401
    assert len(calls) == 1


def test_myku_ldap_error_is_a_wrong_password(api):
    calls = []
    response = post(
        api(
            login_response=httpx.Response(
                500, json={"code": "ldap_error", "message": "x", "user": None}
            ),
            login_calls=calls,
        )
    )
    assert response.status_code == 401
    assert response.json() == {"detail": "invalid_credentials"}
    assert len(calls) == 1


def test_a_myku_answer_that_is_not_a_server_error_is_not_retried(api):
    calls = []
    response = post(api(login_response=httpx.Response(404, text="gone"), login_calls=calls))
    assert response.status_code == 502
    assert len(calls) == 1


def test_kill_switch_is_503(api):
    response = post(api(login_enabled=False))
    assert response.status_code == 503
    assert response.json() == {"detail": "login_disabled"}


def test_missing_database_is_503(api):
    client = api()
    app.dependency_overrides.pop(get_session)
    app.state.engine = None
    response = post(client)
    assert response.status_code == 503
    assert response.json() == {"detail": "database_unavailable"}


def test_validation_errors_do_not_echo_the_input(api):
    client = api()
    response = client.post("/api/exams", json={"username": USERNAME, "password": [PASSWORD]})
    assert response.status_code == 422
    assert PASSWORD not in response.text


def test_schedule_failure_is_502_after_three_tries_with_one_login(api):
    login_calls, schedule_calls = [], []
    client = api(
        schedule_response=httpx.Response(500, text="boom"),
        login_calls=login_calls,
        schedule_calls=schedule_calls,
    )
    assert post(client).status_code == 502
    assert len(login_calls) == 1
    assert len(schedule_calls) == 3


def test_a_schedule_that_fails_once_then_works_gets_the_classes(api):
    calls = []
    failing = httpx.Response(500, text="boom")
    working = httpx.Response(200, json=schedule_payload(class_item("01419211")))
    response = post(api(schedule_response=[failing, working], schedule_calls=calls))
    assert response.status_code == 200
    assert len(calls) == 2


def test_an_overlong_username_or_password_is_refused_before_reaching_myku(api):
    client = api()
    for body in (
        {"username": "b" * 65, "password": PASSWORD},
        {"username": USERNAME, "password": "p" * 129},
    ):
        response = client.post("/api/exams", json=body)
        assert response.status_code == 422


def test_a_flagged_row_is_never_shown_and_its_course_must_be_checked(api, database):
    database([make_row(problem="student ID 691001684 is not 10 digits")])
    body = post(api([class_item("01419211-67")])).json()
    assert body["exams"] == []
    assert body["missing"][0]["course_id"] == "01419211"
    assert body["missing"][0]["needs_check"] is True


def test_a_course_with_no_exam_row_at_all_does_not_need_a_check(api, database):
    database([make_row(course_id="01355304")])
    missing = post(api([class_item("01419211-67")])).json()["missing"]
    assert missing[0]["needs_check"] is False


def test_other_rows_of_a_flagged_course_are_shown_marked_to_check(api, database):
    database(
        [
            make_row(sections=[1], room="LH 1 - 331"),
            make_row(sections=[2], room="LH 1 - 332", problem="time looks wrong"),
        ]
    )
    body = post(api([class_item("01419211-67", section="1")])).json()
    assert [(exam["room"], exam["check_again"]) for exam in body["exams"]] == [("LH 1 - 331", True)]


def test_courses_next_to_a_flagged_one_are_not_marked(api, database):
    database([make_row(course_id="01355304", room="LH 2 - 100"), make_row(problem="bad")])
    classes = [class_item("01355304-67"), class_item("01419211-67")]
    body = post(api(classes)).json()
    assert [(exam["course_id"], exam["check_again"]) for exam in body["exams"]] == [
        ("01355304", False)
    ]
    assert [item["course_id"] for item in body["missing"] if item["needs_check"]] == ["01419211"]


def test_returns_the_class_schedule_with_the_exams(api, database):
    database([make_row()])
    item = class_item("01419211-67", section="2", name="Calculus")
    item["room_name_en"] = "LH4-506"
    item["teacher_name"] = "A. Teacher"
    body = post(api([item])).json()
    entry = body["classes"][0]
    assert entry["course_id"] == "01419211"
    assert entry["course_suffix"] == "67"
    assert entry["section_code"] == "2"
    assert entry["section_type"] == "Lecture"
    assert entry["day"] == "MON"
    assert entry["room"] == "LH4-506"
    assert entry["teacher"] == "A. Teacher"
    assert entry["name_en"] == "Calculus"


def test_classes_are_returned_even_when_no_exam_schedule_is_published(api):
    body = post(api([class_item("01419211-67")])).json()
    assert body["exams"] == []
    assert len(body["classes"]) == 1


def test_a_student_without_classes_gets_an_empty_list(api, database):
    database([make_row()])
    assert post(api([])).json()["classes"] == []


def test_the_response_carries_a_token_for_this_student(api, database):
    token = post(api([class_item("01419211-67")])).json()["token"]
    expected = owner_code(STUDENT_CODE, "test-owner-pepper")
    assert verify(token, "test-token-secret", clock.time()) == expected


@pytest.mark.parametrize("missing", ["token_secret", "owner_pepper"])
def test_a_missing_own_exam_secret_is_503(api, missing):
    client = api()
    settings = make_settings()
    app.dependency_overrides[get_settings] = lambda: replace(settings, **{missing: SecretStr("")})
    response = post(client)
    assert response.status_code == 503
    assert response.json() == {"detail": "login_disabled"}
