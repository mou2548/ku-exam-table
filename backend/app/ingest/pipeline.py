import hashlib
from dataclasses import asdict, dataclass, field
from pathlib import Path

from sqlalchemy import func, select

from app.db.models import Document, ExamRow
from app.ingest.parser.combined import parse_exam_pdf
from app.ingest.parser.document import read_document_facts
from app.ingest.parser.engineering import parse_engineering_pdf

PARSERS = {"registrar": parse_exam_pdf, "eng": parse_engineering_pdf}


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


def resolve(name, given, detected):
    if given and detected and given != detected:
        raise IngestError(f"{name} is {given} but the PDF says {detected}")
    value = given or detected
    if value is None:
        raise IngestError(f"could not read the {name} from the PDF, pass it explicitly")
    return value


def published_row_count(session, publisher, campus, term, exam_type):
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
    return session.scalar(
        select(func.count()).select_from(ExamRow).where(ExamRow.document_id == previous.id)
    )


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
    previous_count = published_row_count(session, publisher, campus, term, exam_type)
    problems = checks(parsed, facts, previous_count) if checks else ["no checks were run"]
    document = Document(
        url=url or path.resolve().as_uri(),
        sha256=digest,
        publisher=publisher,
        campus=campus,
        term=term,
        exam_type=exam_type,
        version_label=version_label,
        is_draft=facts.is_draft,
        status="quarantined" if problems else "published",
    )
    session.add(document)
    session.flush()
    session.add_all(ExamRow(document_id=document.id, **asdict(row)) for row in parsed.rows)
    session.commit()
    return IngestResult(
        document.id,
        document.status,
        len(parsed.rows),
        len(parsed.unparsed),
        already_stored=False,
        problems=problems,
    )


def publish_document(session, document_id):
    document = session.get(Document, document_id)
    if document is None:
        raise IngestError(f"no document with id {document_id}")
    document.status = "published"
    session.commit()
    return document
