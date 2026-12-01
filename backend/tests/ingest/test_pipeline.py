from datetime import date, time
from functools import cache
from pathlib import Path

import pytest
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session

from app.db.base import Base
from app.db.models import Document, ExamRow
from app.ingest import pipeline
from app.ingest.checks import CheckReport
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
    result = ingest_pdf(
        session,
        MIDTERM,
        publisher="registrar",
        checks=lambda parsed, facts, previous_count: CheckReport(),
    )
    assert result.status == "published"


def test_failing_checks_quarantine_the_document_and_report_why(session):
    result = ingest_pdf(
        session,
        MIDTERM,
        publisher="registrar",
        checks=lambda parsed, facts, previous_count: CheckReport(["row count dropped"]),
    )
    assert result.status == "quarantined"
    assert result.problems == ["row count dropped"]


def test_checks_receive_the_parse_result_and_document_facts(session):
    seen = {}

    def checks(parsed, facts, previous_count):
        seen["rows"] = len(parsed.rows)
        seen["term"] = facts.term
        return CheckReport()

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


def seed_document(session, status, row_count, **changes):
    values = {
        "url": "https://registrar.test/old.pdf",
        "sha256": f"{status}{row_count}".ljust(64, "0"),
        "publisher": "registrar",
        "campus": "bangkhen",
        "term": "2569/1",
        "exam_type": "midterm",
        "is_draft": True,
        "status": status,
    }
    document = Document(**{**values, **changes})
    session.add(document)
    session.flush()
    for _ in range(row_count):
        session.add(
            ExamRow(
                document_id=document.id,
                course_id="01419211",
                sections=[],
                id_years=[],
                exam_date=date(2026, 8, 18),
                start_time=time(9, 0),
                end_time=time(11, 0),
                dept_run=False,
                online_in_room=False,
                contact_instructor=False,
                page=1,
            )
        )
    session.commit()


def previous_count_seen(session):
    seen = []

    def checks(parsed, facts, previous_count):
        seen.append(previous_count)
        return CheckReport()

    ingest_pdf(session, MIDTERM, publisher="registrar", checks=checks)
    return seen[0]


def test_checks_get_the_row_count_of_the_previous_published_version(session):
    seed_document(session, "published", 5)
    assert previous_count_seen(session) == 5


def test_checks_get_nothing_when_there_is_no_previous_version(session):
    assert previous_count_seen(session) is None


def test_a_quarantined_version_is_not_the_previous_one(session):
    seed_document(session, "quarantined", 5)
    assert previous_count_seen(session) is None


def test_another_term_or_publisher_is_not_the_previous_one(session):
    seed_document(session, "published", 5, term="2568/2")
    seed_document(session, "published", 6, publisher="eng")
    assert previous_count_seen(session) is None


def test_flagged_rows_are_stored_with_their_reason_and_the_document_is_still_published(session):
    def checks(parsed, facts, previous_count):
        return CheckReport(row_problems={0: "range runs backwards", 2: "time looks wrong"})

    result = ingest_pdf(session, MIDTERM, publisher="registrar", checks=checks)
    assert result.status == "published"
    assert result.problems == []
    assert len(result.flagged) == 2
    assert "range runs backwards" in result.flagged[0]
    stored = session.scalars(select(ExamRow).order_by(ExamRow.id)).all()
    assert [row.problem for row in stored if row.problem] == [
        "range runs backwards",
        "time looks wrong",
    ]


def test_a_blocking_problem_quarantines_even_when_rows_are_flagged(session):
    def checks(parsed, facts, previous_count):
        return CheckReport(blocking=["no rows"], row_problems={0: "bad"})

    assert (
        ingest_pdf(session, MIDTERM, publisher="registrar", checks=checks).status == "quarantined"
    )


def test_the_result_lists_what_changed_since_the_previous_version(session):
    seed_document(session, "published", 3, sha256="b" * 64)
    result = ingest_pdf(session, MIDTERM, publisher="registrar", checks=lambda *args: CheckReport())
    assert "01419211" in result.changes.changed + result.changes.removed
    assert len(result.changes.added) > 100


def test_the_first_version_has_no_changes_to_report(session):
    result = ingest_pdf(session, MIDTERM, publisher="registrar", checks=lambda *args: CheckReport())
    assert not result.changes
