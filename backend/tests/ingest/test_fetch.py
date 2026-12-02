from datetime import date
from functools import cache
from pathlib import Path
from types import SimpleNamespace

import httpx
import pytest
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session

from app.db.base import Base
from app.db.models import Document
from app.ingest import pipeline
from app.ingest.checks import checks
from app.ingest.fetch import (
    FetchError,
    download_pdf,
    fetch_new,
    find_candidates,
    uploaded_within,
)

FIXTURES = Path(__file__).resolve().parents[1] / "fixtures"
REGISTRAR = FIXTURES / "registrar-2569-2-midterm-draft.pdf"
ENGINEERING = FIXTURES / "eng-2569-2-final.pdf"
BUSINESS = FIXTURES / "business-2569-2-final.pdf"
LISTING = "https://registrar.ku.ac.th/exam"
TODAY = date(2026, 12, 2)

CENTRAL = "https://registrar.ku.ac.th/wp-content/uploads/2026/11/central-midterm.pdf"
ENG = "https://registrar.ku.ac.th/wp-content/uploads/2026/11/eng-final.pdf"
BUS = "https://registrar.ku.ac.th/wp-content/uploads/2026/11/biz.pdf"

PAGE = f"""
<h2>ภาคปลาย ปีการศึกษา 2569</h2>
<p><a href="{CENTRAL}">ตารางสอบส่วนกลาง (บางเขน)</a> ร่าง 18/11/69</p>
<p><a href="{ENG}">
   คณะวิศวกรรมศาสตร์ </a></p>
<p><a href="{BUS}">คณะบริหารธุรกิจ</a></p>
<p><a href="https://registrar.ku.ac.th/wp-content/uploads/2026/11/sci.pdf">คณะวิทยาศาสตร์</a></p>
<p><a href="https://registrar.ku.ac.th/wp-content/uploads/2022/11/old.pdf">ตารางสอบส่วนกลาง (บางเขน)</a></p>
<p><a href="https://example.com/wp-content/uploads/2026/11/x.pdf">ตารางสอบส่วนกลาง (บางเขน)</a></p>
<p><a href="http://registrar.ku.ac.th/wp-content/uploads/2026/11/plain.pdf">ตารางสอบส่วนกลาง (บางเขน)</a></p>
<p><a href="/wp-content/uploads/2026/11/page.html">ตารางสอบส่วนกลาง (บางเขน)</a></p>
<p><a href="{CENTRAL}">ตารางสอบส่วนกลาง (บางเขน)</a></p>
"""

settings = SimpleNamespace(listing_url=LISTING, lookback_months=9, max_bytes=40_000_000)

parse_registrar = cache(pipeline.PARSERS["registrar"])
parse_engineering = cache(pipeline.PARSERS["eng"])
parse_business = cache(pipeline.PARSERS["bus"])


@pytest.fixture(autouse=True)
def reuse_parsed_pdfs(monkeypatch):
    monkeypatch.setitem(pipeline.PARSERS, "registrar", parse_registrar)
    monkeypatch.setitem(pipeline.PARSERS, "eng", parse_engineering)
    monkeypatch.setitem(pipeline.PARSERS, "bus", parse_business)


@pytest.fixture
def session():
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    with Session(engine) as session:
        yield session


def site(files=None, page=PAGE, status=200):
    files = files or {
        CENTRAL: REGISTRAR.read_bytes(),
        ENG: ENGINEERING.read_bytes(),
        BUS: BUSINESS.read_bytes(),
    }
    calls = []

    def handler(request):
        url = str(request.url)
        calls.append(url)
        if url == LISTING:
            return httpx.Response(status, text=page)
        if url in files:
            return httpx.Response(200, content=files[url])
        return httpx.Response(404)

    return httpx.Client(transport=httpx.MockTransport(handler)), calls


class TestFindCandidates:
    def test_keeps_central_engineering_and_business_pdfs_from_this_site(self):
        found = find_candidates(PAGE, LISTING, TODAY, 9)
        assert [(item.publisher, item.campus, item.url) for item in found] == [
            ("registrar", None, CENTRAL),
            ("eng", "bangkhen", ENG),
            ("bus", "bangkhen", BUS),
        ]

    def test_collapses_the_whitespace_in_link_text(self):
        found = find_candidates(PAGE, LISTING, TODAY, 9)
        assert found[1].text == "คณะวิศวกรรมศาสตร์"

    def test_skips_other_faculties_other_hosts_plain_http_and_pages_that_are_not_pdfs(self):
        urls = [item.url for item in find_candidates(PAGE, LISTING, TODAY, 9)]
        assert not any("sci" in url or "example.com" in url or "plain" in url for url in urls)
        assert not any(url.endswith(".html") for url in urls)

    def test_skips_files_uploaded_long_ago(self):
        urls = [item.url for item in find_candidates(PAGE, LISTING, TODAY, 9)]
        assert not any("2022" in url for url in urls)

    def test_reads_encoded_thai_file_names(self):
        page = '<a href="/wp-content/uploads/2026/11/%E0%B8%A3%E0%B9%88%E0%B8%B2%E0%B8%87.PDF">ตารางสอบส่วนกลาง (บางเขน)</a>'
        assert len(find_candidates(page, LISTING, TODAY, 9)) == 1

    def test_finds_nothing_in_a_page_without_links(self):
        assert find_candidates("<p>nothing</p>", LISTING, TODAY, 9) == []


@pytest.mark.parametrize(
    ("url", "months", "expected"),
    [
        ("https://x/wp-content/uploads/2026/12/a.pdf", 9, True),
        ("https://x/wp-content/uploads/2026/03/a.pdf", 9, True),
        ("https://x/wp-content/uploads/2026/02/a.pdf", 9, False),
        ("https://x/wp-content/uploads/2027/01/a.pdf", 9, False),
        ("https://x/files/a.pdf", 9, False),
    ],
)
def test_upload_month_window(url, months, expected):
    assert uploaded_within(url, TODAY, months) is expected


class TestDownload:
    def test_returns_the_bytes_of_a_pdf(self):
        client, _ = site()
        assert download_pdf(client, CENTRAL, 40_000_000).startswith(b"%PDF")

    def test_refuses_something_that_is_not_a_pdf(self):
        client, _ = site({CENTRAL: b"<html>sorry</html>"})
        with pytest.raises(FetchError, match="not a PDF"):
            download_pdf(client, CENTRAL, 40_000_000)

    def test_refuses_a_file_over_the_size_limit(self):
        client, _ = site({CENTRAL: b"%PDF" + b"0" * 2_000_000})
        with pytest.raises(FetchError, match="larger than"):
            download_pdf(client, CENTRAL, 1_000_000)

    def test_reports_an_error_status(self):
        client, _ = site()
        with pytest.raises(FetchError, match="404"):
            download_pdf(client, "https://registrar.ku.ac.th/missing.pdf", 40_000_000)


def documents(session):
    return session.scalar(select(func.count()).select_from(Document))


class TestFetchNew:
    def test_ingests_every_new_pdf_and_remembers_where_it_came_from(self, session):
        client, _ = site()
        outcomes = fetch_new(session, client, settings, checks, today=TODAY)
        assert [outcome.error for outcome in outcomes] == [None, None, None]
        assert documents(session) == 3
        stored = {document.url for document in session.scalars(select(Document))}
        assert stored == {CENTRAL, ENG, BUS}

    def test_does_not_download_a_pdf_it_already_stored(self, session):
        client, calls = site()
        fetch_new(session, client, settings, checks, today=TODAY)
        calls.clear()
        assert fetch_new(session, client, settings, checks, today=TODAY) == []
        assert calls == [LISTING]

    def test_skips_addresses_the_worker_already_gave_up_on(self, session):
        client, calls = site()
        assert (
            fetch_new(session, client, settings, checks, skip={CENTRAL, ENG, BUS}, today=TODAY)
            == []
        )
        assert calls == [LISTING]

    def test_reports_a_bad_download_and_still_handles_the_others(self, session):
        client, _ = site({CENTRAL: b"<html>no</html>", ENG: ENGINEERING.read_bytes()})
        outcomes = fetch_new(session, client, settings, checks, today=TODAY)
        assert "not a PDF" in outcomes[0].error
        assert outcomes[1].error is None
        assert documents(session) == 1

    def test_reports_a_pdf_the_parser_cannot_read_without_stopping(self, session):
        client, _ = site({CENTRAL: b"%PDF-1.4 broken", ENG: ENGINEERING.read_bytes()})
        outcomes = fetch_new(session, client, settings, checks, today=TODAY)
        assert outcomes[0].error and outcomes[1].error is None
        assert documents(session) == 1

    def test_stops_when_the_exam_page_cannot_be_read(self, session):
        client, _ = site(status=503)
        with pytest.raises(FetchError, match="503"):
            fetch_new(session, client, settings, checks, today=TODAY)
