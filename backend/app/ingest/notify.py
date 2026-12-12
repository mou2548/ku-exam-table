import logging

import httpx
from sqlalchemy.orm import Session

from app.db.models import Document
from app.ingest.fetch import Outcome

log = logging.getLogger("ku-exam.fetch")
DISCORD_LIMIT = 1900


def describe(session: Session, outcome: Outcome):
    where = outcome.candidate.url
    if outcome.error:
        return f"Could not ingest {where}: {outcome.error}", True
    result = outcome.result
    document = session.get(Document, result.document_id)
    label = f"{document.publisher} {document.term} {document.exam_type}"
    if result.already_stored:
        return f"Already stored: {label} ({where})", False
    lines = [f"{result.status.capitalize()}: {label}, {result.row_count} rows ({where})"]
    lines += [f"Blocked: {problem}" for problem in result.problems]
    if result.flagged:
        lines.append(f"{len(result.flagged)} rows flagged, students are told to check them.")
    changes = result.changes
    if changes:
        lines.append(
            f"Since the previous version: {len(changes.added)} courses added, "
            f"{len(changes.removed)} removed, {len(changes.changed)} changed."
        )
    return "\n".join(lines), result.status != "published" or bool(result.flagged)


class Notifier:
    def __init__(self, client: httpx.Client, webhook_url=None, heartbeat_url=None):
        self.client = client
        self.webhook_url = webhook_url
        self.heartbeat_url = heartbeat_url

    def say(self, text, attention=False):
        log.log(logging.WARNING if attention else logging.INFO, text)
        if not self.webhook_url:
            return
        try:
            self.client.post(
                self.webhook_url,
                json={"content": text[:DISCORD_LIMIT], "allowed_mentions": {"parse": []}},
            )
        except httpx.HTTPError as error:
            log.warning("could not reach Discord: %s", type(error).__name__)

    def alive(self):
        if not self.heartbeat_url:
            return
        try:
            self.client.get(self.heartbeat_url)
        except httpx.HTTPError as error:
            log.warning("could not reach the heartbeat URL: %s", type(error).__name__)
