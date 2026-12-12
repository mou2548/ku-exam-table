import re
import tempfile
from dataclasses import dataclass
from datetime import date
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlparse

import httpx
from sqlalchemy import select

from app.db.models import Document
from app.ingest.pipeline import IngestError, IngestResult, ingest_pdf

LISTING_URL = "https://registrar.ku.ac.th/exam"

SOURCES = {
    "ตารางสอบส่วนกลาง (บางเขน)": ("registrar", None),
    "คณะวิศวกรรมศาสตร์": ("eng", "bangkhen"),
    "คณะบริหารธุรกิจ": ("bus", "bangkhen"),
}

UPLOAD_MONTH = re.compile(r"/wp-content/uploads/(\d{4})/(\d{2})/")


class FetchError(Exception):
    pass


@dataclass(frozen=True)
class Candidate:
    url: str
    publisher: str
    campus: str | None
    text: str


@dataclass
class Outcome:
    candidate: Candidate
    result: IngestResult | None = None
    error: str | None = None
    retry: bool = False


class AnchorParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
        self.href = None
        self.parts = []

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            self.href = dict(attrs).get("href")
            self.parts = []

    def handle_data(self, data):
        if self.href is not None:
            self.parts.append(data)

    def handle_endtag(self, tag):
        if tag == "a" and self.href is not None:
            self.links.append((self.href, " ".join("".join(self.parts).split())))
            self.href = None


def uploaded_within(url, today, months):
    found = UPLOAD_MONTH.search(url)
    if found is None:
        return False
    age = (today.year - int(found.group(1))) * 12 + today.month - int(found.group(2))
    return 0 <= age <= months


def find_candidates(html, listing_url, today, lookback_months):
    parser = AnchorParser()
    parser.feed(html)
    host = urlparse(listing_url).netloc
    seen = set()
    candidates = []
    for href, text in parser.links:
        url = urljoin(listing_url, href)
        parts = urlparse(url)
        source = next((value for key, value in SOURCES.items() if key in text), None)
        if source is None or parts.scheme != "https" or parts.netloc != host:
            continue
        if not unquote(parts.path).lower().endswith(".pdf") or url in seen:
            continue
        if not uploaded_within(url, today, lookback_months):
            continue
        seen.add(url)
        candidates.append(Candidate(url, source[0], source[1], text))
    return candidates


def download_pdf(client, url, max_bytes):
    chunks = []
    size = 0
    with client.stream("GET", url) as response:
        if response.status_code != 200:
            raise FetchError(f"{url} answered {response.status_code}")
        for chunk in response.iter_bytes():
            size += len(chunk)
            if size > max_bytes:
                raise FetchError(f"{url} is larger than {max_bytes // 1_000_000} MB")
            chunks.append(chunk)
    body = b"".join(chunks)
    if not body.startswith(b"%PDF"):
        raise FetchError(f"{url} is not a PDF")
    return body


def listing_html(client, listing_url):
    response = client.get(listing_url)
    if response.status_code != 200:
        raise FetchError(f"the exam page answered {response.status_code}")
    return response.text


def stored_urls(session):
    return set(session.scalars(select(Document.url)))


def fetch_new(session, client, settings, checks, skip=frozenset(), today=None):
    today = today or date.today()
    html = listing_html(client, settings.listing_url)
    known = stored_urls(session) | set(skip)
    outcomes = []
    for candidate in find_candidates(html, settings.listing_url, today, settings.lookback_months):
        if candidate.url in known:
            continue
        outcomes.append(ingest_candidate(session, client, settings, checks, candidate))
    return outcomes


def ingest_candidate(session, client, settings, checks, candidate):
    try:
        body = download_pdf(client, candidate.url, settings.max_bytes)
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "exam.pdf"
            path.write_bytes(body)
            result = ingest_pdf(
                session,
                path,
                publisher=candidate.publisher,
                campus=candidate.campus,
                url=candidate.url,
                checks=checks,
            )
    except httpx.HTTPError as error:
        session.rollback()
        return Outcome(candidate, error=f"the download failed: {type(error).__name__}", retry=True)
    except (FetchError, IngestError) as error:
        session.rollback()
        return Outcome(candidate, error=str(error))
    except Exception as error:  # noqa: BLE001 - one unreadable PDF must not stop the worker
        session.rollback()
        return Outcome(candidate, error=f"the parser failed: {type(error).__name__}: {error}")
    return Outcome(candidate, result=result)
