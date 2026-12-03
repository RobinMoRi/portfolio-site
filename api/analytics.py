"""
Sends the API's events, errors and logs to PostHog, the same project as the
site.

Off unless POSTHOG_KEY is set. Like the site, it keeps no personal profiles:
every event comes from one anonymous "api" sender, and never carries names,
emails or message text. Logs leave without query strings or client addresses,
because URLs such as /thread/login?login_id=… carry visitors' secrets.
"""

from __future__ import annotations

import copy
import logging
import os
from typing import Any

from opentelemetry._logs import set_logger_provider
from opentelemetry.exporter.otlp.proto.http._log_exporter import OTLPLogExporter
from opentelemetry.exporter.otlp.proto.http.metric_exporter import OTLPMetricExporter
from opentelemetry.sdk._logs import LoggerProvider, LoggingHandler
from opentelemetry.sdk._logs.export import BatchLogRecordProcessor
from opentelemetry.sdk.metrics import MeterProvider
from opentelemetry.sdk.metrics.export import PeriodicExportingMetricReader
from opentelemetry.sdk.resources import Resource
from posthog import Posthog

log = logging.getLogger(__name__)

POSTHOG_KEY = os.getenv("POSTHOG_KEY")
POSTHOG_HOST = "https://eu.i.posthog.com"
DISTINCT_ID = "api"
SERVICE_NAME = "portfolio-api"

METRICS_EVERY_MS = 60_000

_logger_provider: LoggerProvider | None = None
_meter_provider: MeterProvider | None = None
_request_count = None
_request_duration = None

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


def track(event: str, properties: dict[str, Any] | None = None, source: str = "api") -> None:
    """
    Sends an event, such as "chat_thread_created". `source` is "site" for
    events the site sends through the API. Never raises.
    """
    if _client is None:
        return
    try:
        _client.capture(
            event,
            distinct_id=DISTINCT_ID,
            properties={**(properties or {}), "$process_person_profile": False, "source": source},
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


def send_logs() -> None:
    """
    Sends INFO logs and up to PostHog's Logs, over OpenTelemetry: the API's
    own logs and Uvicorn's request and error logs. Call once at startup.
    """
    global _logger_provider
    if not POSTHOG_KEY or _logger_provider is not None:
        return

    _logger_provider = LoggerProvider(resource=Resource.create({"service.name": SERVICE_NAME}))
    set_logger_provider(_logger_provider)
    exporter = OTLPLogExporter(
        endpoint=f"{POSTHOG_HOST}/i/v1/logs",
        headers={"Authorization": f"Bearer {POSTHOG_KEY}"},
    )
    _logger_provider.add_log_record_processor(BatchLogRecordProcessor(exporter))

    handler = _PrivateLoggingHandler(level=logging.INFO, logger_provider=_logger_provider)
    logging.getLogger().addHandler(handler)
    logging.getLogger().setLevel(logging.INFO)
    # Uvicorn's loggers don't pass their records on to the root logger.
    for name in ("uvicorn", "uvicorn.access"):
        logging.getLogger(name).addHandler(handler)


class _PrivateLoggingHandler(LoggingHandler):
    """Strips query strings and client addresses before a record leaves."""

    # The exporters' own logs stay local, so a PostHog outage can't loop.
    LOCAL_ONLY = ("opentelemetry", "urllib3", "requests", "posthog", "backoff")

    def emit(self, record: logging.LogRecord) -> None:
        # The handler sits on several loggers that may pass a record on to
        # each other; send each record once.
        if record.name.startswith(self.LOCAL_ONLY) or getattr(record, "_sent_to_posthog", False):
            return
        record._sent_to_posthog = True
        if record.name == "uvicorn.access" and isinstance(record.args, tuple) and len(record.args) == 5:
            # Uvicorn's access log: (client address, method, path, HTTP version, status).
            record = copy.copy(record)
            client, method, path, version, status = record.args
            record.args = ("-", method, str(path).split("?", 1)[0], version, status)
        super().emit(record)


def send_metrics() -> None:
    """
    Sends request metrics to PostHog's Metrics once a minute, over
    OpenTelemetry: how many requests each route gets and how long they take.
    Call once at startup.
    """
    global _meter_provider, _request_count, _request_duration
    if not POSTHOG_KEY or _meter_provider is not None:
        return

    exporter = OTLPMetricExporter(
        endpoint=f"{POSTHOG_HOST}/i/v1/metrics",
        headers={"Authorization": f"Bearer {POSTHOG_KEY}"},
    )
    _meter_provider = MeterProvider(
        resource=Resource.create({"service.name": SERVICE_NAME}),
        metric_readers=[PeriodicExportingMetricReader(exporter, export_interval_millis=METRICS_EVERY_MS)],
    )
    meter = _meter_provider.get_meter(SERVICE_NAME)
    _request_count = meter.create_counter("http.server.requests", unit="{request}", description="API requests")
    _request_duration = meter.create_histogram("http.server.duration", unit="ms", description="Time to answer a request")


def record_request(route: str, method: str, status: int, duration_ms: float) -> None:
    """Counts one request. `route` is the route's template, never the URL, so no IDs or query strings."""
    if _request_count is None or _request_duration is None:
        return
    attributes = {"http.route": route, "http.method": method, "http.status_code": status}
    _request_count.add(1, attributes)
    _request_duration.record(duration_ms, attributes)


def shutdown() -> None:
    """Sends what is still queued. Call when the API stops."""
    if _client is not None:
        _client.shutdown()
    if _logger_provider is not None:
        _logger_provider.shutdown()
    if _meter_provider is not None:
        _meter_provider.shutdown()
