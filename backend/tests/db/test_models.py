from dataclasses import asdict
from datetime import date, time

import pytest
from sqlalchemy import create_engine, event, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.base import Base
from app.db.models import Document, ExamRow
from app.ingest.parser.models import ParsedRow


@pytest.fixture
def session():
    engine = create_engine("sqlite://")

    @event.listens_for(engine, "connect")
    def enforce_foreign_keys(connection, record):
        connection.execute("PRAGMA foreign_keys=ON")

    Base.metadata.create_all(engine)
    with Session(engine) as session:
        yield session


def make_document(**changes):
    values = {
        "url": "https://registrar.test/exam.pdf",
        "sha256": "a" * 64,
        "publisher": "registrar",
        "campus": "bangkhen",
        "term": "2569/1",
        "exam_type": "midterm",
        "is_draft": True,
        "status": "published",
    }
    return Document(**{**values, **changes})


def make_parsed_row(**changes):
    values = {
        "course_id": "01403231",
        "course_suffix": "65",
        "sections": [1, 2],
        "id_years": ["65", "66"],
        "id_from": "6510100001",
        "id_to": "6510200000",
        "exam_date": date(2026, 8, 15),
        "start_time": time(9, 0),
        "end_time": time(11, 0),
        "room": "LH 4 - 401",
        "building": "LH 4",
        "part": None,
        "dept_run": False,
        "online_in_room": False,
        "page": 5,
        "contact_instructor": False,
    }
    return ParsedRow(**{**values, **changes})


def add_row(session, document, **changes):
    row = ExamRow(document_id=document.id, **asdict(make_parsed_row(**changes)))
    session.add(row)
    session.flush()
    return row


def test_a_parsed_row_round_trips(session):
    document = make_document()
    session.add(document)
    session.flush()
    add_row(session, document)
    session.expire_all()
    row = session.scalars(select(ExamRow)).one()
    expected = asdict(make_parsed_row())
    assert {column: getattr(row, column) for column in expected} == expected


def test_fetched_at_is_filled_in(session):
    document = make_document()
    session.add(document)
    session.flush()
    session.refresh(document)
    assert document.fetched_at is not None


def test_same_sha256_cannot_be_stored_twice(session):
    session.add(make_document())
    session.flush()
    session.add(make_document(url="https://registrar.test/other.pdf"))
    with pytest.raises(IntegrityError):
        session.flush()


@pytest.mark.parametrize("changes", [{"exam_type": "quiz"}, {"status": "draft"}])
def test_unknown_exam_type_and_status_are_rejected(session, changes):
    session.add(make_document(**changes))
    with pytest.raises(IntegrityError):
        session.flush()


def test_course_id_must_have_8_digits(session):
    document = make_document()
    session.add(document)
    session.flush()
    with pytest.raises(IntegrityError):
        add_row(session, document, course_id="0140323")


def test_rows_are_deleted_with_their_document(session):
    document = make_document()
    session.add(document)
    session.flush()
    add_row(session, document)
    session.delete(document)
    session.flush()
    session.expire_all()
    assert session.scalars(select(ExamRow)).all() == []
