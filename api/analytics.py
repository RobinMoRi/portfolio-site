"""
Sends the API's events and errors to PostHog, the same project as the site.

Off unless POSTHOG_KEY is set. Like the site, it keeps no personal profiles:
every event comes from one anonymous "api" sender, and never carries names,
emails or message text.
"""

from __future__ import annotations

import logging
import os
from typing import Any

from posthog import Posthog

log = logging.getLogger(__name__)

POSTHOG_KEY = os.getenv("POSTHOG_KEY")
POSTHOG_HOST = "https://eu.i.posthog.com"
DISTINCT_ID = "api"

_client: Posthog | None = (
    Posthog(
        POSTHOG_KEY,
        host=POSTHOG_HOST,
        # Errors are sent from the exception handler in main.py, which sees
        # the errors FastAPI catches; autocapture would miss those.
        enable_exception_autocapture=False,
        # Local variables can hold visitors' messages and emails.
        capture_exception_code_variables=False,
        disable_geoip=True,
    )
    if POSTHOG_KEY
    else None
)


def track(event: str, properties: dict[str, Any] | None = None) -> None:
    """Sends an event, such as "chat_thread_created". Never raises."""
    if _client is None:
        return
    try:
        _client.capture(
            event,
            distinct_id=DISTINCT_ID,
            properties={**(properties or {}), "$process_person_profile": False, "source": "api"},
        )
    except Exception:
        log.exception("Couldn't send %s to PostHog", event)


def track_error(error: BaseException, path: str) -> None:
    """Sends an unexpected error to PostHog's error tracking. Never raises."""
    if _client is None:
        return
    try:
        _client.capture_exception(
            error,
            distinct_id=DISTINCT_ID,
            properties={"$process_person_profile": False, "source": "api", "path": path},
        )
    except Exception:
        log.exception("Couldn't send an error to PostHog")


def shutdown() -> None:
    """Sends what is still queued. Call when the API stops."""
    if _client is not None:
        _client.shutdown()
