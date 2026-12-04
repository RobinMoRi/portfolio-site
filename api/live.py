"""
Pushes new chat messages to the visitors who have that conversation open,
with Server-Sent Events. gateway.py feeds it the messages from Discord.

The browser gets six kinds of events:
- status: {"live": true|false}, whether messages are being pushed right now.
  While false, the browser falls back to polling.
- message: a new message, in the same shape as GET /thread/messages.
- edit: a message was edited, with its new text and edited_timestamp.
- reaction: someone added or removed a reaction; fetch the conversation again
  for the new counts.
- resync: the push connection to Discord was down for a while; fetch the
  conversation again, since messages may have been missed.
- typing: Robin is typing a reply. Discord repeats it about every 8 seconds
  while he types, so the browser shows it for TYPING_SECONDS after the last
  one, or until his message arrives.

Subscribers are kept in memory, so this assumes a single API process.
"""

from __future__ import annotations

import asyncio
import json
from collections.abc import AsyncIterator
from typing import Any

# Comments every so often keep idle connections open through Cloudflare,
# which closes them after 100 seconds without data.
KEEPALIVE_SECONDS = 25
# A client that stops reading misses events beyond this; it resyncs on reconnect.
QUEUE_SIZE = 100
# How long the browser shows "typing" after Discord's last typing event.
TYPING_SECONDS = 10

_subscribers: dict[str, set[asyncio.Queue]] = {}
_live = False


def is_live() -> bool:
    return _live


def set_live(value: bool) -> None:
    """Called by the gateway when its connection to Discord comes or goes."""
    global _live
    if value == _live:
        return
    _live = value
    for queues in _subscribers.values():
        for queue in queues:
            _put(queue, ("status", {"live": value}))
            if value:
                _put(queue, ("resync", {}))


def publish_message(message: dict[str, Any]) -> None:
    """Called by the gateway for every new message in the server."""
    queues = _subscribers.get(str(message.get("channel_id")))
    if not queues:
        return
    # Meta messages carry the visitor's name, email and browser details for
    # Robin; like GET /thread/messages, never send them to the browser.
    if message.get("embeds") or not message.get("content"):
        return
    payload = public_message(message)
    for queue in queues:
        _put(queue, ("message", payload))


def publish_edit(message: dict[str, Any]) -> None:
    """Called by the gateway when a message in the server changes."""
    queues = _subscribers.get(str(message.get("channel_id")))
    if not queues:
        return
    # Discord also sends updates that aren't edits, such as a link preview
    # being added; those have no edited_timestamp.
    if not message.get("edited_timestamp"):
        return
    # Same rule as new messages: meta messages never reach the browser.
    if message.get("embeds") or not message.get("content"):
        return
    payload = public_message(message)
    for queue in queues:
        _put(queue, ("edit", payload))


def publish_reaction(event: dict[str, Any]) -> None:
    """Called by the gateway when a reaction is added or removed."""
    queues = _subscribers.get(str(event.get("channel_id")))
    if not queues:
        return
    for queue in queues:
        _put(queue, ("reaction", {"message_id": event.get("message_id")}))


def publish_typing(event: dict[str, Any]) -> None:
    """Called by the gateway when someone starts typing in a channel."""
    queues = _subscribers.get(str(event.get("channel_id")))
    if not queues:
        return
    # Only that someone is typing; not who, so no Discord IDs reach the browser.
    for queue in queues:
        _put(queue, ("typing", {"seconds": TYPING_SECONDS}))


def public_message(message: dict[str, Any]) -> dict[str, Any]:
    """Only what the chat shows."""
    author = message.get("author") or {}
    return {
        "id": message["id"],
        "content": message["content"],
        "timestamp": message["timestamp"],
        "edited_timestamp": message.get("edited_timestamp"),
        "author": {"id": author.get("id"), "username": author.get("username"), "bot": bool(author.get("bot"))},
    }


async def stream(thread_id: str) -> AsyncIterator[str]:
    """The event stream for one conversation. Ends when the browser disconnects."""
    queue: asyncio.Queue = asyncio.Queue(QUEUE_SIZE)
    _subscribers.setdefault(thread_id, set()).add(queue)
    try:
        # The browser's EventSource reconnects after 3 seconds if the stream drops.
        yield "retry: 3000\n\n"
        yield _event("status", {"live": _live})
        while True:
            try:
                kind, data = await asyncio.wait_for(queue.get(), KEEPALIVE_SECONDS)
            except asyncio.TimeoutError:
                yield ": keep-alive\n\n"
                continue
            yield _event(kind, data)
    finally:
        queues = _subscribers.get(thread_id)
        if queues is not None:
            queues.discard(queue)
            if not queues:
                del _subscribers[thread_id]


def subscriber_count() -> int:
    return sum(len(queues) for queues in _subscribers.values())


def _put(queue: asyncio.Queue, item: tuple[str, dict]) -> None:
    try:
        queue.put_nowait(item)
    except asyncio.QueueFull:
        pass


def _event(kind: str, data: dict) -> str:
    return f"event: {kind}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"
