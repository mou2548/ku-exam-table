import json
import logging

import httpx
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.db.base import Base
from app.db.models import Document
from app.ingest.diff import Changes
from app.ingest.fetch import Candidate, Outcome
from app.ingest.notify import DISCORD_LIMIT, Notifier, describe
from app.ingest.pipeline import IngestResult

URL = "https://registrar.ku.ac.th/exam.pdf"
WEBHOOK = "https://discord.com/api/webhooks/1/secret-webhook-token"
BEAT = "https://beat.example/ping/secret-beat-id"


@pytest.fixture
def session():
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    with Session(engine) as session:
        yield session


def make_candidate():
    return Candidate(url=URL, publisher="registrar", campus="bangkhen", text="exam")


def add_document(session, status="published"):
    document = Document(
        url=URL,
        sha256="a" * 64,
        publisher="registrar",
        campus="bangkhen",
        term="2569-1",
        exam_type="midterm",
        version_label=None,
        is_draft=False,
        status=status,
    )
    session.add(document)
    session.commit()
    return document


def test_describe_error_outcome(session):
    outcome = Outcome(make_candidate(), error="timed out")
    text, attention = describe(session, outcome)
    assert attention is True
    assert text == f"Could not ingest {URL}: timed out"


def test_describe_already_stored(session):
    document = add_document(session)
    result = IngestResult(document.id, "published", 10, 0, already_stored=True)
    text, attention = describe(session, Outcome(make_candidate(), result=result))
    assert attention is False
    assert text == f"Already stored: registrar 2569-1 midterm ({URL})"


def test_describe_published_without_flags_or_changes(session):
    document = add_document(session)
    result = IngestResult(document.id, "published", 42, 0, already_stored=False)
    text, attention = describe(session, Outcome(make_candidate(), result=result))
    assert attention is False
    assert text == f"Published: registrar 2569-1 midterm, 42 rows ({URL})"


def test_describe_quarantined_lists_blocked_problems(session):
    document = add_document(session, status="quarantined")
    result = IngestResult(
        document.id,
        "quarantined",
        5,
        2,
        already_stored=False,
        problems=["missing dates", "too few rows"],
    )
    text, attention = describe(session, Outcome(make_candidate(), result=result))
    assert attention is True
    assert text.splitlines() == [
        f"Quarantined: registrar 2569-1 midterm, 5 rows ({URL})",
        "Blocked: missing dates",
        "Blocked: too few rows",
    ]


def test_describe_flagged_published_requests_attention(session):
    document = add_document(session)
    result = IngestResult(
        document.id,
        "published",
        12,
        0,
        already_stored=False,
        flagged=["page 1 course 01204111: room changed", "page 2 course 01204112: check"],
    )
    text, attention = describe(session, Outcome(make_candidate(), result=result))
    assert attention is True
    assert "2 rows flagged, students are told to check them." in text.splitlines()


def test_describe_includes_course_changes(session):
    document = add_document(session)
    changes = Changes(added=["01204111"], removed=["01204112", "01204113"], changed=["01204114"])
    result = IngestResult(
        document.id,
        "published",
        20,
        0,
        already_stored=False,
        changes=changes,
    )
    text, attention = describe(session, Outcome(make_candidate(), result=result))
    assert attention is False
    assert "Since the previous version: 1 courses added, 2 removed, 1 changed." in text.splitlines()


def test_say_truncates_message_to_discord_limit():
    seen = []

    def handler(request):
        seen.append((request.method, str(request.url), request.content))
        return httpx.Response(204)

    client = httpx.Client(transport=httpx.MockTransport(handler))
    Notifier(client, webhook_url=WEBHOOK).say("x" * (DISCORD_LIMIT + 50))
    assert len(seen) == 1
    method, url, body = seen[0]
    assert (method, url) == ("POST", WEBHOOK)
    sent = json.loads(body)
    assert sent["content"] == "x" * DISCORD_LIMIT
    assert sent["allowed_mentions"] == {"parse": []}


def test_say_without_webhook_makes_no_request():
    seen = []
    client = httpx.Client(transport=httpx.MockTransport(lambda req: seen.append(req)))
    Notifier(client, webhook_url=None).say("hello")
    assert seen == []


def test_say_logs_at_info_or_warning_by_attention(caplog):
    caplog.set_level(logging.INFO, logger="ku-exam.fetch")
    client = httpx.Client(transport=httpx.MockTransport(lambda req: httpx.Response(204)))
    notifier = Notifier(client)
    notifier.say("routine update")
    notifier.say("needs attention", attention=True)
    levels = [(record.levelno, record.message) for record in caplog.records]
    assert levels == [
        (logging.INFO, "routine update"),
        (logging.WARNING, "needs attention"),
    ]


def test_say_logs_exception_type_without_webhook_url(caplog):
    def fail(request):
        raise httpx.ConnectError("connection refused")

    caplog.set_level(logging.WARNING, logger="ku-exam.fetch")
    client = httpx.Client(transport=httpx.MockTransport(fail))
    Notifier(client, webhook_url=WEBHOOK).say("hello")
    assert "ConnectError" in caplog.text
    assert "secret-webhook-token" not in caplog.text
    assert WEBHOOK not in caplog.text


def test_alive_without_heartbeat_makes_no_request():
    seen = []
    client = httpx.Client(transport=httpx.MockTransport(lambda req: seen.append(req)))
    Notifier(client, heartbeat_url=None).alive()
    assert seen == []


def test_alive_sends_get_to_heartbeat_url():
    seen = []

    def handler(request):
        seen.append((request.method, str(request.url)))
        return httpx.Response(200)

    client = httpx.Client(transport=httpx.MockTransport(handler))
    Notifier(client, heartbeat_url=BEAT).alive()
    assert seen == [("GET", BEAT)]


def test_alive_swallows_http_error_and_logs_without_url(caplog):
    def fail(request):
        raise httpx.ReadTimeout("timed out")

    caplog.set_level(logging.WARNING, logger="ku-exam.fetch")
    client = httpx.Client(transport=httpx.MockTransport(fail))
    Notifier(client, heartbeat_url=BEAT).alive()
    assert "ReadTimeout" in caplog.text
    assert "secret-beat-id" not in caplog.text
    assert BEAT not in caplog.text


@pytest.mark.parametrize("status", [401, 404, 429, 500])
def test_say_logs_a_refused_message_with_the_status_but_not_the_url(caplog, status):
    caplog.set_level(logging.WARNING, logger="ku-exam.fetch")
    client = httpx.Client(transport=httpx.MockTransport(lambda req: httpx.Response(status)))
    assert Notifier(client, webhook_url=WEBHOOK).say("hello") == f"answered {status}"
    assert f"Discord answered {status}" in caplog.text
    assert "secret-webhook-token" not in caplog.text


def test_alive_logs_a_refused_ping_with_the_status_but_not_the_url(caplog):
    caplog.set_level(logging.WARNING, logger="ku-exam.fetch")
    client = httpx.Client(transport=httpx.MockTransport(lambda req: httpx.Response(404)))
    assert Notifier(client, heartbeat_url=BEAT).alive() == "answered 404"
    assert "the heartbeat URL answered 404" in caplog.text
    assert "secret-beat-id" not in caplog.text


def test_say_and_alive_report_sent():
    client = httpx.Client(transport=httpx.MockTransport(lambda req: httpx.Response(204)))
    notifier = Notifier(client, webhook_url=WEBHOOK, heartbeat_url=BEAT)
    assert notifier.say("hello") == "sent"
    assert notifier.alive() == "sent"
