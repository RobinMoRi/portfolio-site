"""
Serves the CV PDF, built from the published content and cached until the
next publish in Prismic.
"""

from __future__ import annotations

import logging
import threading
import time

import analytics
from cv.content import build_cv, fetch_documents, master_ref
from cv.render import MAX_PAGES, render

log = logging.getLogger(__name__)

# How often to ask Prismic whether something was published.
REF_CHECK_SECONDS = 60

_lock = threading.Lock()
_ref: str | None = None
_ref_checked_at = 0.0
_pdf: bytes | None = None
_pdf_ref: str | None = None
_name = "CV"


def get_cv() -> tuple[bytes, str]:
    """The PDF and its file name, such as Robin_Moreno_Rinding_CV.pdf."""
    global _ref, _ref_checked_at, _pdf, _pdf_ref, _name
    with _lock:
        now = time.monotonic()
        if _ref is None or now - _ref_checked_at > REF_CHECK_SECONDS:
            try:
                _ref = master_ref()
                _ref_checked_at = now
            except Exception:
                # Prismic is down: keep serving the last CV if there is one.
                if _pdf is None:
                    raise
                log.exception("Couldn't reach Prismic; serving the cached CV")

        if _pdf is None or _pdf_ref != _ref:
            cv = build_cv(fetch_documents(_ref))
            pdf, pages = render(cv)
            analytics.track("cv_generated", {"pages": pages, "too_long": pages > MAX_PAGES})
            if pages > MAX_PAGES:
                log.warning("The CV is %d pages, more than %d", pages, MAX_PAGES)
            _pdf, _pdf_ref = pdf, _ref
            _name = "_".join((cv.get("name") or "CV").split()) + "_CV.pdf"

        return _pdf, _name
