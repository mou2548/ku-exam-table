import logging
from types import SimpleNamespace

import httpx
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.db.base import Base
from app.ingest import worker
from app.ingest.notify import Notifier
from tests.ingest.test_fetch import (
    BUS,
    BUSINESS,
    CENTRAL,
    ENG,
    ENGINEERING,
    LISTING,
    PAGE,
    REGISTRAR,
    TODAY,
)

WEBHOOK = "https://discord.com/api/webhooks/1/secret-token"
BEAT = "https://beat.example/ping/abc"


def settings(**changes):
    values = {
        "listing_url": LISTING,
        "interval_minutes": 180,
        "lookback_months": 9,
        "max_bytes": 40_000_000,
        "webhook_url": WEBHOOK,
        "heartbeat_url": BEAT,
    }
    return worker.WorkerSettings(**{**values, **changes})


class Recorder:
    def __init__(self, listing_status=200, files=None, discord_status=204):
        self.requests = []
        self.files = files or {
            CENTRAL: REGISTRAR.read_bytes(),
            ENG: ENGINEERING.read_bytes(),
            BUS: BUSINESS.read_bytes(),
        }
        self.listing_status = listing_status
        self.discord_status = discord_status

    def handler(self, request):
        url = str(request.url)
        self.requests.append((request.method, url, request.content))
        if url == LISTING:
            return httpx.Response(self.listing_status, text=PAGE)
        if url == WEBHOOK:
            return httpx.Response(self.discord_status)
        if url == BEAT:
            return httpx.Response(200)
        return (
            httpx.Response(200, content=self.files.get(url, b""))
            if url in self.files
            else httpx.Response(404)
        )

    def client(self):
        return httpx.Client(transport=httpx.MockTransport(self.handler))

    def posts(self):
        return [item for item in self.requests if item[0] == "POST"]

    def beats(self):
        return [item for item in self.requests if item[1] == BEAT]


@pytest.fixture
def session():
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    with Session(engine) as session:
        yield session


def run(session, recorder, config=None, seen=None):
    client = recorder.client()
    config = config or settings()
    notifier = Notifier(client, config.webhook_url, config.heartbeat_url)
    seen = set() if seen is None else seen
    return worker.run_once(session, client, notifier, config, seen, today=TODAY), seen


def test_announces_each_new_pdf_and_pings_the_heartbeat(session):
    recorder = Recorder()
    ok, seen = run(session, recorder)
    assert ok
    assert len(recorder.posts()) == 3
    assert len(recorder.beats()) == 1
    assert seen == {CENTRAL, ENG, BUS}


def test_says_nothing_new_when_nothing_changed_but_still_pings(session):
    recorder = Recorder()
    run(session, recorder)
    again = Recorder()
    ok, _ = run(session, again)
    assert ok and again.posts() == [] and len(again.beats()) == 1


def test_a_bad_download_is_reported_once_per_run_and_not_retried_in_the_same_process(session):
    recorder = Recorder(
        files={
            CENTRAL: b"<html>no</html>",
            ENG: ENGINEERING.read_bytes(),
            BUS: BUSINESS.read_bytes(),
        }
    )
    _, seen = run(session, recorder)
    first_posts = len(recorder.posts())
    assert any(b"not a PDF" in item[2] for item in recorder.posts())
    again = Recorder(
        files={
            CENTRAL: b"<html>no</html>",
            ENG: ENGINEERING.read_bytes(),
            BUS: BUSINESS.read_bytes(),
        }
    )
    run(session, again, seen=seen)
    assert first_posts == 3 and again.posts() == []


def test_a_broken_exam_page_alerts_and_skips_the_heartbeat(session):
    recorder = Recorder(listing_status=503)
    ok, _ = run(session, recorder)
    assert not ok
    assert len(recorder.posts()) == 1 and b"503" in recorder.posts()[0][2]
    assert recorder.beats() == []


def test_works_without_discord_or_a_heartbeat(session):
    recorder = Recorder()
    ok, _ = run(session, recorder, settings(webhook_url=None, heartbeat_url=None))
    assert ok and recorder.posts() == [] and recorder.beats() == []


def test_a_failing_discord_does_not_stop_the_run(session):
    def refuse(request):
        raise httpx.ConnectError("down")

    client = httpx.Client(transport=httpx.MockTransport(refuse))
    notifier = Notifier(client, WEBHOOK, None)
    notifier.say("hello")


def test_the_webhook_address_never_reaches_the_logs(monkeypatch, caplog):
    caplog.set_level(logging.INFO)
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    monkeypatch.setattr(worker, "load_settings", lambda: settings())
    worker.main(["--once"], engine=engine, client=Recorder(discord_status=500).client())
    assert "secret-token" not in caplog.text
    assert "Discord" not in caplog.text or "secret-token" not in caplog.text


def test_loads_settings_with_defaults_and_overrides():
    plain = worker.load_settings({})
    assert plain.listing_url == LISTING and plain.interval_minutes == 180
    assert plain.webhook_url is None and plain.heartbeat_url is None
    custom = worker.load_settings(
        {"FETCH_INTERVAL_MINUTES": "15", "DISCORD_WEBHOOK_URL": WEBHOOK, "FETCH_MAX_MB": "5"}
    )
    assert custom.interval_minutes == 15 and custom.webhook_url == WEBHOOK
    assert custom.max_bytes == 5_000_000


def test_once_exits_with_zero_when_the_run_worked_and_one_when_it_did_not(monkeypatch):
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    monkeypatch.setattr(
        worker, "load_settings", lambda: settings(webhook_url=None, heartbeat_url=None)
    )
    good = Recorder().client()
    assert worker.main(["--once"], engine=engine, client=good) == 0
    bad = Recorder(listing_status=500).client()
    assert worker.main(["--once"], engine=engine, client=bad) == 1


def test_dry_run_lists_the_pdfs_and_stores_nothing(monkeypatch, capsys):
    monkeypatch.setattr(worker, "load_settings", lambda: settings())
    monkeypatch.setattr(worker, "date", SimpleNamespace(today=lambda: TODAY))
    assert worker.main(["--dry-run"], client=Recorder().client()) == 0
    out = capsys.readouterr().out
    assert CENTRAL in out and ENG in out and "registrar" in out


@pytest.mark.parametrize(
    "target", ["http://registrar.ku.ac.th/x.pdf", "https://192.168.34.201:8006/x"]
)
def test_a_redirect_off_the_registrar_site_is_refused(target):
    def handler(request):
        if request.url.host == "registrar.ku.ac.th" and request.url.scheme == "https":
            return httpx.Response(302, headers={"Location": target})
        return httpx.Response(200, content=b"%PDF")

    client = httpx.Client(
        transport=httpx.MockTransport(handler),
        follow_redirects=True,
        event_hooks={"response": [worker.stay_on_host]},
    )
    with pytest.raises(worker.FetchError):
        client.get("https://registrar.ku.ac.th/a.pdf")


def test_a_redirect_on_the_same_site_is_followed():
    def handler(request):
        if request.url.path == "/a.pdf":
            return httpx.Response(302, headers={"Location": "/b.pdf"})
        return httpx.Response(200, content=b"%PDF")

    client = httpx.Client(
        transport=httpx.MockTransport(handler),
        follow_redirects=True,
        event_hooks={"response": [worker.stay_on_host]},
    )
    assert client.get("https://registrar.ku.ac.th/a.pdf").content == b"%PDF"


def test_test_alerts_sends_one_message_and_one_ping(monkeypatch, capsys):
    monkeypatch.setattr(worker, "load_settings", lambda: settings())
    recorder = Recorder()
    assert worker.main(["--test-alerts"], client=recorder.client()) == 0
    assert len(recorder.posts()) == 1 and len(recorder.beats()) == 1
    out = capsys.readouterr().out
    assert "Discord: sent" in out and "Heartbeat: sent" in out
    assert "secret" not in out


def test_test_alerts_fails_and_says_why_when_discord_refuses(monkeypatch, capsys):
    monkeypatch.setattr(worker, "load_settings", lambda: settings())
    assert worker.main(["--test-alerts"], client=Recorder(discord_status=404).client()) == 1
    assert "Discord: answered 404" in capsys.readouterr().out


def test_test_alerts_says_when_nothing_is_set(monkeypatch, capsys):
    monkeypatch.setattr(
        worker, "load_settings", lambda: settings(webhook_url=None, heartbeat_url=None)
    )
    assert worker.main(["--test-alerts"], client=Recorder().client()) == 1
    out = capsys.readouterr().out
    assert "Discord: not set" in out and "Heartbeat: not set" in out
