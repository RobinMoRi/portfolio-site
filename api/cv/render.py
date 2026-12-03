"""Turns the CV's content into a PDF with Typst."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import typst

HERE = Path(__file__).parent
TEMPLATE = HERE / "template" / "cv.typ"
FONTS = HERE / "fonts"

# Aim for two pages; three is the most the CV may grow to.
MAX_PAGES = 3


def render(cv: dict[str, Any]) -> tuple[bytes, int]:
    """Returns the PDF and its number of pages."""
    options = {
        "root": str(TEMPLATE.parent),
        "font_paths": [str(FONTS)],
        # Only the bundled fonts, so the PDF looks the same on every machine.
        "ignore_system_fonts": True,
        "sys_inputs": {"data": json.dumps(cv, ensure_ascii=False)},
    }
    pdf = typst.compile(str(TEMPLATE), format="pdf", **options)
    pages = json.loads(typst.query(str(TEMPLATE), "<page-count>", field="value", one=True, **options))
    return pdf, int(pages)
