import hashlib
from dataclasses import asdict, dataclass, field, replace
from pathlib import Path

from sqlalchemy import func, select

from app.db.models import Document, ExamRow
from app.ingest.checks import CheckReport
from app.ingest.diff import Changes, changed_courses
from app.ingest.parser.business import parse_business_pdf
from app.ingest.parser.combined import parse_exam_pdf
from app.ingest.parser.document import read_document_facts
from app.ingest.parser.engineering import parse_engineering_pdf

PARSERS = {"registrar": parse_exam_pdf, "eng": parse_engineering_pdf, "bus": parse_business_pdf}


class IngestError(Exception):
    pass


@dataclass
class IngestResult:
    document_id: int
    status: str
    row_count: int
    unparsed_count: int
    already_stored: bool
    problems: list[str] = field(default_factory=list)
    flagged: list[str] = field(default_factory=list)
    changes: Changes = field(default_factory=Changes)


def resolve(name, given, detected):
    if given and detected and given != detected:
        raise IngestError(f"{name} is {given} but the PDF says {detected}")
    value = given or detected
    if value is None:
        raise IngestError(f"could not read the {name} from the PDF, pass it explicitly")
    return value


def previous_published_rows(session, publisher, campus, term, exam_type):
    previous = session.scalar(
        select(Document)
        .where(
            Document.status == "published",
            Document.publisher == publisher,
            Document.campus == campus,
            Document.term == term,
            Document.exam_type == exam_type,
        )
        .order_by(Document.fetched_at.desc(), Document.id.desc())
    )
    if previous is None:
        return None
    return list(session.scalars(select(ExamRow).where(ExamRow.document_id == previous.id)))


def ingest_pdf(
    session,
    path,
    publisher,
    campus=None,
    term=None,
    exam_type=None,
    url=None,
    version_label=None,
    checks=None,
):
    if publisher not in PARSERS:
        raise IngestError(f"unknown publisher {publisher}")
    path = Path(path)
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    existing = session.scalar(select(Document).where(Document.sha256 == digest))
    if existing is not None:
        count = session.scalar(
            select(func.count()).select_from(ExamRow).where(ExamRow.document_id == existing.id)
        )
        return IngestResult(existing.id, existing.status, count, 0, already_stored=True)

    facts = read_document_facts(path)
    term = resolve("term", term, facts.term)
    exam_type = resolve("exam type", exam_type, facts.exam_type)
    campus = resolve("campus", campus, facts.campus)

    parsed = PARSERS[publisher](path)
    previous_rows = previous_published_rows(session, publisher, campus, term, exam_type)
    previous_count = None if previous_rows is None else len(previous_rows)
    report = (
        checks(
            parsed, replace(facts, term=term, exam_type=exam_type, campus=campus), previous_count
        )
        if checks
        else CheckReport(["no checks were run"])
    )
    document = Document(
        url=url or path.resolve().as_uri(),
        sha256=digest,
        publisher=publisher,
        campus=campus,
        term=term,
        exam_type=exam_type,
        version_label=version_label,
        is_draft=facts.is_draft,
        status="quarantined" if report.blocking else "published",
    )
    session.add(document)
    session.flush()
    session.add_all(
        ExamRow(
            document_id=document.id, **{**asdict(row), "problem": report.row_problems.get(index)}
        )
        for index, row in enumerate(parsed.rows)
    )
    session.commit()
    return IngestResult(
        document.id,
        document.status,
        len(parsed.rows),
        len(parsed.unparsed),
        already_stored=False,
        problems=report.blocking,
        flagged=[
            f"page {parsed.rows[index].page} course {parsed.rows[index].course_id}: {problem}"
            for index, problem in report.row_problems.items()
        ],
        changes=changed_courses(previous_rows, parsed.rows) if previous_rows else Changes(),
    )


def publish_document(session, document_id):
    document = session.get(Document, document_id)
    if document is None:
        raise IngestError(f"no document with id {document_id}")
    document.status = "published"
    session.commit()
    return document
