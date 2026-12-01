from pathlib import Path

import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.db.base import Base
from app.db.models import Document
from app.ingest import cli
from app.ingest.checks import CheckReport
from app.ingest.cli import main

MIDTERM = Path(__file__).resolve().parents[1] / "fixtures" / "registrar-2569-1-midterm.pdf"


@pytest.fixture
def engine(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'cli.db'}")
    Base.metadata.create_all(engine)
    return engine


def block_everything(parsed, facts, previous_count):
    return CheckReport(blocking=["parser looks broken"])


def test_ingest_then_force_publish(engine, capsys, monkeypatch):
    monkeypatch.setattr(cli, "checks", block_everything)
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


def test_a_blocked_document_prints_why(engine, capsys, monkeypatch):
    monkeypatch.setattr(cli, "checks", block_everything)
    main(["--file", str(MIDTERM)], engine=engine)
    assert "blocked: parser looks broken" in capsys.readouterr().out


def test_the_real_midterm_is_published_and_lists_the_courses_students_must_check(engine, capsys):
    main(["--file", str(MIDTERM)], engine=engine)
    output = capsys.readouterr().out
    assert "as published" in output
    assert "4 rows flagged" in output
    for course in ("01417111", "01417116", "01422111"):
        assert course in output
