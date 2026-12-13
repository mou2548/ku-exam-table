import argparse
import logging
import os
import sys
import time
from dataclasses import dataclass
from datetime import date

import httpx
from sqlalchemy.orm import Session

from app.db.session import make_engine
from app.ingest.checks import checks
from app.ingest.fetch import LISTING_URL, FetchError, fetch_new, find_candidates, listing_html
from app.ingest.notify import Notifier, describe

USER_AGENT = "KU-Exam-Table-fetcher/1.0"


@dataclass(frozen=True)
class WorkerSettings:
    listing_url: str
    interval_minutes: int
    lookback_months: int
    max_bytes: int
    webhook_url: str | None
    heartbeat_url: str | None


def stay_on_host(response):
    if not response.has_redirect_location:
        return
    target = response.request.url.join(response.headers["Location"])
    if target.scheme != "https" or target.host != response.request.url.host:
        raise FetchError(f"{response.request.url.host} redirected to another site")


def load_settings(environ=os.environ):
    return WorkerSettings(
        listing_url=environ.get("EXAM_LISTING_URL", LISTING_URL),
        interval_minutes=int(environ.get("FETCH_INTERVAL_MINUTES", "180")),
        lookback_months=int(environ.get("FETCH_LOOKBACK_MONTHS", "9")),
        max_bytes=int(environ.get("FETCH_MAX_MB", "40")) * 1_000_000,
        webhook_url=environ.get("DISCORD_WEBHOOK_URL") or None,
        heartbeat_url=environ.get("HEARTBEAT_URL") or None,
    )


def run_once(session, client, notifier, settings, seen, today=None):
    try:
        outcomes = fetch_new(session, client, settings, checks, skip=seen, today=today)
    except (FetchError, httpx.HTTPError) as error:
        notifier.say(f"Could not read the exam page: {error}", attention=True)
        return False
    for outcome in outcomes:
        if not outcome.retry:
            seen.add(outcome.candidate.url)
        text, attention = describe(session, outcome)
        notifier.say(text, attention)
    notifier.alive()
    return True


def show_candidates(client, settings):
    html = listing_html(client, settings.listing_url)
    for candidate in find_candidates(
        html, settings.listing_url, date.today(), settings.lookback_months
    ):
        print(f"{candidate.publisher}\t{candidate.url}\t{candidate.text}")


def test_alerts(notifier):
    discord = notifier.say("Test message from the KU Exam Table worker. Alerts reach this channel.")
    heartbeat = notifier.alive()
    print(f"Discord: {discord}")
    print(f"Heartbeat: {heartbeat}")
    return 0 if discord == heartbeat == "sent" else 1


def build_parser():
    parser = argparse.ArgumentParser(prog="python -m app.ingest.worker")
    parser.add_argument("--once", action="store_true", help="check once and exit")
    parser.add_argument("--dry-run", action="store_true", help="list the PDFs found, store nothing")
    parser.add_argument(
        "--test-alerts",
        action="store_true",
        help="send one test message to Discord and one heartbeat ping, then exit",
    )
    return parser


def main(argv=None, engine=None, client=None):
    args = build_parser().parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    settings = load_settings()
    notify_client = client or httpx.Client(headers={"User-Agent": USER_AGENT}, timeout=10)
    client = client or httpx.Client(
        headers={"User-Agent": USER_AGENT},
        timeout=30,
        follow_redirects=True,
        event_hooks={"response": [stay_on_host]},
    )
    notifier = Notifier(notify_client, settings.webhook_url, settings.heartbeat_url)
    if args.test_alerts:
        return test_alerts(notifier)
    if args.dry_run:
        show_candidates(client, settings)
        return 0
    engine = engine or make_engine()
    seen = set()
    while True:
        with Session(engine) as session:
            ok = run_once(session, client, notifier, settings, seen)
        if args.once:
            return 0 if ok else 1
        time.sleep(settings.interval_minutes * 60)


if __name__ == "__main__":
    sys.exit(main())
