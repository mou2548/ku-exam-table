import argparse
import sys

from sqlalchemy.orm import Session

from app.db.session import make_engine
from app.ingest.checks import checks
from app.ingest.pipeline import IngestError, ingest_pdf, publish_document


def build_parser():
    parser = argparse.ArgumentParser(prog="python -m app.ingest.cli")
    action = parser.add_mutually_exclusive_group(required=True)
    action.add_argument("--file", help="PDF to ingest")
    action.add_argument("--force-publish", type=int, metavar="DOCUMENT_ID")
    parser.add_argument("--publisher", choices=["registrar", "eng", "bus"], default="registrar")
    parser.add_argument("--campus")
    parser.add_argument("--term", help="for example 2569/2")
    parser.add_argument("--exam-type", choices=["midterm", "final"])
    parser.add_argument("--url")
    parser.add_argument("--version-label")
    return parser


def main(argv=None, engine=None):
    args = build_parser().parse_args(argv)
    engine = engine or make_engine()
    with Session(engine) as session:
        try:
            if args.force_publish is not None:
                document = publish_document(session, args.force_publish)
                print(f"document {document.id} is now published")
                return 0
            result = ingest_pdf(
                session,
                args.file,
                publisher=args.publisher,
                campus=args.campus,
                term=args.term,
                exam_type=args.exam_type,
                url=args.url,
                version_label=args.version_label,
                checks=checks,
            )
        except IngestError as error:
            print(f"error: {error}", file=sys.stderr)
            return 1
    if result.already_stored:
        print(f"already stored as document {result.document_id} ({result.status})")
        return 0
    print(
        f"stored document {result.document_id} as {result.status}: "
        f"{result.row_count} rows, {result.unparsed_count} unparsed"
    )
    for problem in result.problems:
        print(f"  blocked: {problem}")
    if result.flagged:
        print(f"  {len(result.flagged)} rows flagged, students are told to check these courses:")
        for line in result.flagged:
            print(f"  - {line}")
    if result.changes:
        changes = result.changes
        print(
            f"  since the previous version: {len(changes.added)} courses added, "
            f"{len(changes.removed)} removed, {len(changes.changed)} changed"
        )
    return 0


if __name__ == "__main__":
    sys.exit(main())
