"""
Reads the CV's content from Prismic and shapes it for the Typst template.

Most of it is shared with the website: the jobs and degrees
(reusableexperience), side projects (sideproject), and name, email and links
(home). Each job can have formal CV wording in its "CV" tab, which falls back
to the website text. What only the CV has lives in the `cv` document.
"""

from __future__ import annotations

import json
import os
import re
from datetime import date
from typing import Any
from urllib.parse import urlparse

import requests

REPOSITORY = os.getenv("PRISMIC_REPOSITORY", "romori-portfolio")
API = f"https://{REPOSITORY}.cdn.prismic.io/api/v2"
TIMEOUT = 10

MONTHS = ["Jan.", "Feb.", "Mar.", "Apr.", "May", "Jun.", "Jul.", "Aug.", "Sep.", "Oct.", "Nov.", "Dec."]

Document = dict[str, Any]
Run = dict[str, Any]  # {"text", "bold", "italic", "url"}


# ── Prismic ─────────────────────────────────────────────────────────────


def master_ref() -> str:
    """The ref of the published content. It changes on every publish."""
    response = requests.get(API, timeout=TIMEOUT)
    response.raise_for_status()
    return next(ref["ref"] for ref in response.json()["refs"] if ref.get("isMasterRef"))


def fetch_documents(ref: str, access_token: str | None = None) -> dict[str, list[Document]]:
    """Every document the CV uses, keyed by type."""
    types = ["home", "cv", "aboutme", "reusableexperience", "sideproject"]
    documents: dict[str, list[Document]] = {name: [] for name in types}
    page = 1
    while True:
        params = {
            "ref": ref,
            "q": f"[[any(document.type, {json.dumps(types)})]]",
            "lang": "*",
            "pageSize": 100,
            "page": page,
        }
        if access_token:
            params["access_token"] = access_token
        response = requests.get(f"{API}/documents/search", params=params, timeout=TIMEOUT)
        response.raise_for_status()
        body = response.json()
        for document in body["results"]:
            documents[document["type"]].append(document)
        if page >= body["total_pages"]:
            return documents
        page += 1


# ── Shaping ─────────────────────────────────────────────────────────────


def build_cv(documents: dict[str, list[Document]]) -> dict[str, Any]:
    """The data the Typst template reads. See cv/template/cv.typ."""
    home = _single(documents, "home")
    cv = _single(documents, "cv")
    experiences = [doc for doc in documents["reusableexperience"] if not doc["data"].get("cv_hide")]
    current = next((doc for doc in experiences if _is_current(doc)), None)

    position = cv.get("position") or (current and current["data"].get("title")) or ""

    summary = _paragraphs(cv.get("summary"))
    if not summary:
        about = _single(documents, "aboutme")
        summary = [p for slice_ in about.get("slices", []) for p in _paragraphs(slice_["primary"].get("textblock"))]

    sections: list[dict[str, Any]] = []
    if summary:
        sections.append({"title": "Summary", "kind": "paragraphs", "paragraphs": summary})

    education = [_experience_entry(doc) for doc in _newest_first(experiences) if "education" in doc["tags"]]
    work = [_experience_entry(doc) for doc in _newest_first(experiences) if "education" not in doc["tags"]]
    projects = [
        _project_entry(doc)
        for doc in _newest_first(documents["sideproject"])
        if doc["data"].get("cv_show")
    ]
    extracurricular = [_extracurricular_entry(item) for item in cv.get("extracurricular") or []]

    for title, entries in [
        ("Education", education),
        ("Work Experience", work),
        ("Side Projects", projects),
        ("Extracurricular Activity", extracurricular),
    ]:
        if entries:
            sections.append({"title": title, "kind": "entries", "entries": entries})

    for title, field in [("Certifications and courses", "courses"), ("Skills", "skills")]:
        rows = [
            {"label": row.get("label") or "", "value": row.get("items") or ""}
            for row in cv.get(field) or []
            if row.get("label") or row.get("items")
        ]
        if rows:
            sections.append({"title": title, "kind": "table", "rows": rows})

    sections.append({"title": "References", "kind": "text", "text": cv.get("references") or "Available upon request"})

    return {
        "name": home.get("name") or "",
        "position": position,
        "address": cv.get("address") or "",
        "contacts": _contacts(home, cv),
        "sections": sections,
    }


def _single(documents: dict[str, list[Document]], type_: str) -> dict[str, Any]:
    return documents[type_][0]["data"] if documents[type_] else {}


def _contacts(home: dict[str, Any], cv: dict[str, Any]) -> list[dict[str, str]]:
    contacts = []
    if cv.get("phone"):
        contacts.append({"icon": "phone", "text": cv["phone"], "url": "tel:" + re.sub(r"[^\d+]", "", cv["phone"])})
    if home.get("email"):
        contacts.append({"icon": "email", "text": home["email"], "url": "mailto:" + home["email"]})
    for link in home.get("links") or []:
        url = (link.get("url") or {}).get("url")
        if not url:
            continue
        host = urlparse(url).hostname or ""
        handle = urlparse(url).path.strip("/").split("/")[-1] or host
        icon = "github" if "github.com" in host else "linkedin" if "linkedin.com" in host else "web"
        contacts.append({"icon": icon, "text": handle, "url": url})
    return contacts


def _experience_entry(doc: Document) -> dict[str, Any]:
    data = doc["data"]
    # Degrees have no skills line on the CV; their skill tags are for the site.
    is_degree = "education" in doc["tags"]
    return {
        "org": data.get("institute") or "",
        "location": data.get("cv_location") or "",
        "title": data.get("cv_title") or data.get("title") or "",
        "date": _period(data.get("start"), data.get("end"), _is_current(doc)),
        "bullets": _bullets(data.get("cv_description")) or _bullets(data.get("description")),
        "skills": [] if is_degree else [item["skill"] for item in data.get("skills") or [] if item.get("skill")],
    }


def _project_entry(doc: Document) -> dict[str, Any]:
    data = doc["data"]
    return {
        "org": data.get("cv_org") or data.get("title") or "",
        "location": data.get("cv_location") or "",
        "title": data.get("cv_title") or "",
        "date": _period(data.get("start"), data.get("end"), False),
        "bullets": _bullets(data.get("cv_description")) or _bullets(data.get("description")),
        "skills": [skill.strip() for skill in (data.get("cv_skills") or "").split(",") if skill.strip()],
    }


def _extracurricular_entry(item: dict[str, Any]) -> dict[str, Any]:
    return {
        "org": item.get("org") or "",
        "location": item.get("location") or "",
        "title": item.get("title") or "",
        "date": _period(item.get("start"), item.get("end"), False),
        "bullets": _bullets(item.get("description")),
        "skills": [],
    }


def _is_current(doc: Document) -> bool:
    data = doc["data"]
    return bool(data.get("active")) or (bool(data.get("start")) and not data.get("end"))


def _newest_first(docs: list[Document]) -> list[Document]:
    return sorted(docs, key=lambda doc: doc["data"].get("start") or "", reverse=True)


def _period(start: str | None, end: str | None, current: bool) -> str:
    """ "Aug. 2016 - Jun. 2018", or "Feb. 2023 - Present"."""
    if not start:
        return ""
    finish = "Present" if current or not end else _month(end)
    return f"{_month(start)} - {finish}"


def _month(value: str) -> str:
    day = date.fromisoformat(value)
    return f"{MONTHS[day.month - 1]} {day.year}"


# ── Rich text ───────────────────────────────────────────────────────────


def _bullets(field: list[dict[str, Any]] | None) -> list[list[Run]]:
    """Every paragraph or list item becomes one bullet."""
    return [_runs(block) for block in field or [] if block.get("text", "").strip()]


def _paragraphs(field: list[dict[str, Any]] | None) -> list[list[Run]]:
    return _bullets(field)


def _runs(block: dict[str, Any]) -> list[Run]:
    """Splits a block's text where its bold, italic and link spans start and end."""
    text: str = block.get("text", "")
    spans = block.get("spans", [])
    cuts = sorted({0, len(text), *(s["start"] for s in spans), *(s["end"] for s in spans)})
    runs: list[Run] = []
    for start, end in zip(cuts, cuts[1:]):
        active = [s for s in spans if s["start"] <= start and s["end"] >= end]
        runs.append({
            "text": text[start:end],
            "bold": any(s["type"] == "strong" for s in active),
            "italic": any(s["type"] == "em" for s in active),
            "url": next((s["data"].get("url") for s in active if s["type"] == "hyperlink"), None),
        })
    return [run for run in runs if run["text"]]
