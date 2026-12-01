from pathlib import Path

import pytest

from app.ingest.parser.document import DocumentFacts, read_document_facts

FIXTURES = Path(__file__).resolve().parents[1] / "fixtures"


@pytest.mark.parametrize(
    "filename, expected",
    [
        ("registrar-2569-1-midterm.pdf", DocumentFacts("2569/1", "midterm", "bangkhen", True)),
        ("registrar-2569-1-final.pdf", DocumentFacts("2569/1", "final", "bangkhen", True)),
        (
            "registrar-2569-2-midterm-draft.pdf",
            DocumentFacts("2569/2", "midterm", "bangkhen", True),
        ),
        ("registrar-2569-2-final-draft.pdf", DocumentFacts("2569/2", "final", "bangkhen", True)),
        ("eng-2569-2-midterm.pdf", DocumentFacts("2569/2", "midterm", None, False)),
        ("eng-2569-2-final.pdf", DocumentFacts("2569/2", "final", None, False)),
    ],
)
def test_document_facts(filename, expected):
    assert read_document_facts(FIXTURES / filename) == expected
