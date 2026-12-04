"""
The site's own events, such as a visitor opening the terminal, sent through
the API instead of straight from the browser.

Ad blockers such as uBlock block PostHog's address for custom events, but not
the site's own API, so events sent this way arrive. The API passes on only the
events and values listed here, so the route can't be used to fill PostHog with
anything else.
"""

from __future__ import annotations

import re
from typing import Any, Callable

from pydantic import BaseModel, Field

# A command name or an easter egg, such as "vim" or "theme-light". No spaces
# or @, so a visitor typing an email or a sentence never reaches PostHog.
_NAME = re.compile(r"^[a-z0-9._:/-]{1,40}$")


def _one_of(*options: str) -> Callable[[Any], bool]:
    return lambda value: value in options


def _name(value: Any) -> bool:
    return isinstance(value, str) and bool(_NAME.match(value))


def _flag(value: Any) -> bool:
    return isinstance(value, bool)


def _count(low: int, high: int) -> Callable[[Any], bool]:
    # bool is a kind of int in Python, so rule it out first.
    return lambda value: isinstance(value, int) and not isinstance(value, bool) and low <= value <= high


# Each event and the properties it may carry. Mirrors `Events` in
# portfolio-frontend/lib/analytics.ts.
ALLOWED: dict[str, dict[str, Callable[[Any], bool]]] = {
    "terminal_opened": {"via": _one_of("keyboard", "button")},
    "terminal_command": {"command": _name, "known": _flag},
    "easter_egg_found": {"egg": _name},
    "chat_opened": {"via": _one_of("button", "terminal")},
    "chat_started": {},
    "chat_message_sent": {},
    # The drone game, UAV Courier. Wrong deliveries cost points, so a score can be negative.
    "game_played": {
        "score": _count(-10_000, 100_000),
        "delivered": _count(0, 1_000),
        "hallucinations": _count(0, 1_000),
        "beat_agent": _flag,
    },
}


class SiteEvent(BaseModel):
    event: str = Field(max_length=40)
    properties: dict[str, Any] = Field(default_factory=dict)


def clean(event: SiteEvent) -> dict[str, Any] | None:
    """The event's properties if the event and every value are allowed, otherwise None."""
    rules = ALLOWED.get(event.event)
    if rules is None or set(event.properties) - set(rules):
        return None
    if not all(rules[key](value) for key, value in event.properties.items()):
        return None
    return dict(event.properties)


# Crawlers and link previews that fetch the CV aren't people downloading it.
_BOT = re.compile(r"bot|crawl|spider|slurp|preview|facebookexternalhit|headless|curl|wget|python", re.I)


def is_bot(user_agent: str | None) -> bool:
    return not user_agent or bool(_BOT.search(user_agent))
