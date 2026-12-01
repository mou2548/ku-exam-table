from sqlalchemy import select

from app.db.models import Document, ExamRow


def published_documents(session, term, campus):
    return list(
        session.scalars(
            select(Document)
            .where(Document.status == "published", Document.term == term, Document.campus == campus)
            .order_by(Document.fetched_at.desc(), Document.id.desc())
        )
    )


def latest_ids(documents):
    newest = {}
    for document in documents:
        newest.setdefault((document.exam_type, document.publisher), document.id)
    return set(newest.values())


def rows_of_documents(session, document_ids):
    return list(session.scalars(select(ExamRow).where(ExamRow.document_id.in_(document_ids))))
