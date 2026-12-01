from functools import cache
from pathlib import Path

import pytest
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session

from app.db.base import Base
from app.db.models import Document, ExamRow
from app.ingest import pipeline
from app.ingest.pipeline import IngestError, ingest_pdf, publish_document

FIXTURES = Path(__file__).resolve().parents[1] / "fixtures"
MIDTERM = FIXTURES / "registrar-2569-1-midterm.pdf"
ENGINEERING = FIXTURES / "eng-2569-2-final.pdf"

parse_once = cache(pipeline.PARSERS["registrar"])


@pytest.fixture(autouse=True)
def reuse_parsed_pdfs(monkeypatch):
    monkeypatch.setitem(pipeline.PARSERS, "registrar", parse_once)


@pytest.fixture
def session():
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    with Session(engine) as session:
        yield session


def count(session, model):
    return session.scalar(select(func.count()).select_from(model))


def test_stores_the_document_and_every_parsed_row(session):
    result = ingest_pdf(session, MIDTERM, publisher="registrar")
    document = session.get(Document, result.document_id)
    assert (document.term, document.exam_type, document.campus) == ("2569/1", "midterm", "bangkhen")
    assert document.is_draft is True
    assert result.unparsed_count == 0
    assert result.row_count > 0
    assert count(session, ExamRow) == result.row_count


def test_without_checks_the_document_is_quarantined(session):
    result = ingest_pdf(session, MIDTERM, publisher="registrar")
    assert result.status == "quarantined"
    assert result.problems == ["no checks were run"]


def test_passing_checks_publish_the_document(session):
    result = ingest_pdf(session, MIDTERM, publisher="registrar", checks=lambda parsed, facts: [])
    assert result.status == "published"


def test_failing_checks_quarantine_the_document_and_report_why(session):
    result = ingest_pdf(
        session, MIDTERM, publisher="registrar", checks=lambda parsed, facts: ["row count dropped"]
    )
    assert result.status == "quarantined"
    assert result.problems == ["row count dropped"]


def test_checks_receive_the_parse_result_and_document_facts(session):
    seen = {}

    def checks(parsed, facts):
        seen["rows"] = len(parsed.rows)
        seen["term"] = facts.term
        return []

    result = ingest_pdf(session, MIDTERM, publisher="registrar", checks=checks)
    assert seen == {"rows": result.row_count, "term": "2569/1"}


def test_the_same_file_is_not_stored_twice(session):
    first = ingest_pdf(session, MIDTERM, publisher="registrar")
    second = ingest_pdf(session, MIDTERM, publisher="registrar")
    assert second.already_stored is True
    assert second.document_id == first.document_id
    assert second.row_count == first.row_count
    assert count(session, Document) == 1


def test_a_term_that_disagrees_with_the_pdf_is_refused(session):
    with pytest.raises(IngestError, match="2569/1"):
        ingest_pdf(session, MIDTERM, publisher="registrar", term="2569/2")
    assert count(session, Document) == 0


def test_an_unreadable_campus_must_be_given(session):
    with pytest.raises(IngestError, match="campus"):
        ingest_pdf(session, ENGINEERING, publisher="eng")
    result = ingest_pdf(session, ENGINEERING, publisher="eng", campus="bangkhen")
    assert session.get(Document, result.document_id).publisher == "eng"


def test_force_publish_changes_the_status(session):
    result = ingest_pdf(session, MIDTERM, publisher="registrar")
    assert publish_document(session, result.document_id).status == "published"


def test_force_publish_of_a_missing_document_fails(session):
    with pytest.raises(IngestError):
        publish_document(session, 999)


def test_engineering_files_are_parsed_with_the_engineering_parser(session):
    result = ingest_pdf(session, ENGINEERING, publisher="eng", campus="bangkhen")
    assert (result.row_count, result.unparsed_count) == (160, 0)
    document = session.get(Document, result.document_id)
    assert (document.term, document.exam_type, document.is_draft) == ("2569/2", "final", False)


def test_an_unknown_publisher_is_refused(session):
    with pytest.raises(IngestError, match="publisher"):
        ingest_pdf(session, MIDTERM, publisher="sci")
