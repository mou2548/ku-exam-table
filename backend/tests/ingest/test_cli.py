from pathlib import Path

import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.db.base import Base
from app.db.models import Document
from app.ingest.cli import main

MIDTERM = Path(__file__).resolve().parents[1] / "fixtures" / "registrar-2569-1-midterm.pdf"


@pytest.fixture
def engine(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'cli.db'}")
    Base.metadata.create_all(engine)
    return engine


def test_ingest_then_force_publish(engine, capsys):
    assert main(["--file", str(MIDTERM)], engine=engine) == 0
    assert "as quarantined" in capsys.readouterr().out
    with Session(engine) as session:
        document_id = session.scalar(select(Document.id))
    assert main(["--force-publish", str(document_id)], engine=engine) == 0
    with Session(engine) as session:
        assert session.get(Document, document_id).status == "published"


def test_ingesting_twice_says_so(engine, capsys):
    main(["--file", str(MIDTERM)], engine=engine)
    capsys.readouterr()
    assert main(["--file", str(MIDTERM)], engine=engine) == 0
    assert "already stored" in capsys.readouterr().out


def test_a_wrong_term_exits_with_an_error(engine, capsys):
    assert main(["--file", str(MIDTERM), "--term", "2569/2"], engine=engine) == 1
    assert "error:" in capsys.readouterr().err


def test_a_file_and_force_publish_cannot_be_combined(engine):
    with pytest.raises(SystemExit):
        main(["--file", str(MIDTERM), "--force-publish", "1"], engine=engine)


def test_a_quarantined_document_prints_what_is_wrong(engine, capsys):
    main(["--file", str(MIDTERM)], engine=engine)
    output = capsys.readouterr().out
    assert "student ID restriction looks wrong" in output
    assert "01417111" in output
