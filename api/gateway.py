"""
Listens to Discord's Gateway, a websocket that pushes events as they happen,
so Robin's replies reach the chat right away instead of on its next poll.
Every new or edited message goes to live.py, which passes it on to the
browsers that have that conversation open.

The bot needs the Message Content intent, turned on in the Discord Developer
Portal under Bot → Privileged Gateway Intents; without it, Discord refuses
the connection (close code 4014). If the Gateway can't be used, the chat
keeps working by polling.

Protocol: https://discord.com/developers/docs/events/gateway
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import random
from typing import Any

from websockets.asyncio.client import ClientConnection, connect
from websockets.exceptions import ConnectionClosed

import live

log = logging.getLogger(__name__)

GATEWAY_URL = os.getenv("DISCORD_GATEWAY_URL", "wss://gateway.discord.gg/?v=10&encoding=json")

# Messages in the server (GUILD_MESSAGES), with their text (MESSAGE_CONTENT),
# their reactions (GUILD_MESSAGE_REACTIONS) and who is typing
# (GUILD_MESSAGE_TYPING).
INTENTS = (1 << 9) | (1 << 10) | (1 << 11) | (1 << 15)

REACTION_EVENTS = {
    "MESSAGE_REACTION_ADD",
    "MESSAGE_REACTION_REMOVE",
    "MESSAGE_REACTION_REMOVE_ALL",
    "MESSAGE_REACTION_REMOVE_EMOJI",
}

# Close codes where reconnecting can't help, such as a wrong token (4004) or
# the Message Content intent not being turned on (4014).
FATAL_CLOSE_CODES = {4004, 4010, 4011, 4012, 4013, 4014}

MAX_BACKOFF_SECONDS = 60

# Gateway opcodes.
DISPATCH, HEARTBEAT, IDENTIFY, RECONNECT, INVALID_SESSION, HELLO, HEARTBEAT_ACK = 0, 1, 2, 7, 9, 10, 11


async def run_forever() -> None:
    """Stays connected to the Gateway until cancelled, reconnecting with backoff."""
    token = os.getenv("DISCORD_AUTH_TOKEN")
    if not token:
        log.warning("DISCORD_AUTH_TOKEN isn't set; the chat will poll instead of getting live messages")
        return

    delay = 1.0
    while True:
        try:
            await _session(token)
            delay = 1.0
        except asyncio.CancelledError:
            live.set_live(False)
            raise
        except ConnectionClosed as closed:
            code = closed.rcvd.code if closed.rcvd else None
            if code in FATAL_CLOSE_CODES:
                live.set_live(False)
                log.error(
                    "Discord's Gateway refused the connection (close code %s). The chat falls back to polling. "
                    "For 4014, turn on the Message Content intent in the Discord Developer Portal.",
                    code,
                )
                return
            log.warning("Discord's Gateway closed the connection (close code %s); reconnecting", code)
        except Exception:
            log.exception("Lost the connection to Discord's Gateway; reconnecting")

        live.set_live(False)
        await asyncio.sleep(delay + random.random())
        delay = min(delay * 2, MAX_BACKOFF_SECONDS)


async def _session(token: str) -> None:
    """One connection: identify, then pass messages on until Discord asks for a new one."""
    # Discord has its own heartbeat, so websocket pings are off.
    async with connect(GATEWAY_URL, ping_interval=None, max_size=2**22) as ws:
        hello = json.loads(await ws.recv())
        if hello.get("op") != HELLO:
            raise RuntimeError(f"Expected HELLO from the Gateway, got op {hello.get('op')}")
        state: dict[str, Any] = {"seq": None, "acked": True}
        heartbeat = asyncio.create_task(_heartbeat(ws, hello["d"]["heartbeat_interval"] / 1000, state))
        try:
            await _send(ws, IDENTIFY, {
                "token": token,
                "intents": INTENTS,
                "properties": {"os": "linux", "browser": "romori.dev", "device": "romori.dev"},
            })
            async for raw in ws:
                event = json.loads(raw)
                if event.get("s") is not None:
                    state["seq"] = event["s"]
                op = event.get("op")
                if op == DISPATCH:
                    _dispatch(event.get("t"), event.get("d") or {})
                elif op == HEARTBEAT:
                    await _send(ws, HEARTBEAT, state["seq"])
                elif op == HEARTBEAT_ACK:
                    state["acked"] = True
                elif op in (RECONNECT, INVALID_SESSION):
                    # Start a fresh session. Browsers resync once it's up.
                    return
        finally:
            heartbeat.cancel()


async def _heartbeat(ws: ClientConnection, interval: float, state: dict[str, Any]) -> None:
    # Discord asks for the first heartbeat at a random point in the interval.
    await asyncio.sleep(interval * random.random())
    while True:
        if not state["acked"]:
            # No answer to the last heartbeat: the connection is dead.
            log.warning("Discord's Gateway stopped answering heartbeats; reconnecting")
            await ws.close(4000)
            return
        state["acked"] = False
        await _send(ws, HEARTBEAT, state["seq"])
        await asyncio.sleep(interval)


def _dispatch(kind: str | None, data: dict[str, Any]) -> None:
    if kind == "READY":
        log.info("Connected to Discord's Gateway; chat messages are pushed live")
        live.set_live(True)
    elif kind == "MESSAGE_CREATE":
        live.publish_message(data)
    elif kind == "MESSAGE_UPDATE":
        live.publish_edit(data)
    elif kind in REACTION_EVENTS:
        live.publish_reaction(data)
    elif kind == "TYPING_START":
        live.publish_typing(data)


async def _send(ws: ClientConnection, op: int, data: Any) -> None:
    await ws.send(json.dumps({"op": op, "d": data}))
