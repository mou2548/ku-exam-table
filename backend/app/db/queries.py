from sqlalchemy import select

from app.db.models import Document, ExamRow

VERSIONS_KEPT = 5


def published_documents(session, term, campus, exam_types):
    documents = session.scalars(
        select(Document)
        .where(
            Document.status == "published",
            Document.term == term,
            Document.campus == campus,
            Document.exam_type.in_(exam_types),
        )
        .order_by(Document.fetched_at.desc(), Document.id.desc())
    )
    kept = []
    counts = {}
    for document in documents:
        group = (document.exam_type, document.publisher)
        counts[group] = counts.get(group, 0) + 1
        if counts[group] <= VERSIONS_KEPT:
            kept.append(document)
    return kept


def latest_ids(documents):
    newest = {}
    for document in documents:
        newest.setdefault((document.exam_type, document.publisher), document.id)
    return set(newest.values())


def rows_of_documents(session, document_ids):
    return list(session.scalars(select(ExamRow).where(ExamRow.document_id.in_(document_ids))))
