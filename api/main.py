"""
Proxy for Discord, used to get around Discord's CORS policy.
Also lists public GitHub repositories for the terminal's `repos` command, and
serves the CV as a PDF generated from Prismic.
"""

import asyncio
import json
import logging
import os
import re
import secrets
import threading
import time
from contextlib import asynccontextmanager
from datetime import datetime

import analytics
import gateway
import live
import redis.asyncio as redis
import requests
from cv import service as cv_service
from discord import DISCORD_ID, DiscordApi
from fastapi import APIRouter, Depends, FastAPI, HTTPException, Request, Response, status
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from fastapi.openapi.docs import get_swagger_ui_html
from fastapi.openapi.utils import get_openapi
from fastapi.security import HTTPBasic, HTTPBasicCredentials
from fastapi.staticfiles import StaticFiles
from fastapi_limiter import FastAPILimiter
from fastapi_limiter.depends import RateLimiter
from github import GithubApi, keep_cache_warm
from models import (
    EditMessageData,
    InitThreadData,
    InitThreadResponse,
    Message,
    MessageDataResponse,
    ReactionData,
    is_emoji,
    is_public_message,
)
from pydantic import ValidationError
from site_events import SiteEvent, clean, is_bot

log = logging.getLogger(__name__)

DOCS_USERNAME = os.getenv("DOCS_USERNAME")
DOCS_PASSWORD = os.getenv("DOCS_PASSWORD")
REDIS_HOST = os.getenv("REDIS_HOST")

analytics.send_logs()
analytics.send_metrics()


# TODO: Fix redis hos
@asynccontextmanager
async def lifespan(_: FastAPI):
    redis_connection = redis.from_url(f"redis://{REDIS_HOST}/0", encoding="utf8")
    await FastAPILimiter.init(redis_connection)
    # Loads the repository list in the background, so the first visitor after
    # a deploy doesn't wait about two seconds for GitHub.
    stop_warming = threading.Event()
    threading.Thread(target=keep_cache_warm, args=(stop_warming,), name="github-cache", daemon=True).start()
    # Listens to Discord for new chat messages and pushes them to visitors.
    listening = asyncio.create_task(gateway.run_forever())
    yield
    listening.cancel()
    stop_warming.set()
    await FastAPILimiter.close()
    analytics.shutdown()


app = FastAPI(
    lifespan=lifespan,
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)


@app.middleware("http")
async def measure_request(request: Request, call_next):
    """Counts each request and times it, by route, for PostHog's Metrics."""
    started = time.perf_counter()
    status_code = 500
    try:
        response = await call_next(request)
        status_code = response.status_code
        return response
    finally:
        route = request.scope.get("route")
        analytics.record_request(
            getattr(route, "path", "unmatched"),
            request.method,
            status_code,
            (time.perf_counter() - started) * 1000,
        )


@app.exception_handler(Exception)
async def report_unexpected_error(request: Request, error: Exception):
    """Sends errors such as Discord or GitHub failing to PostHog's error tracking."""
    analytics.track_error(error, request.url.path)
    return JSONResponse(status_code=500, content={"detail": "Internal server error"})

security = HTTPBasic()

origins = [
    "http://localhost",
    "http://localhost:8000",
    "https://romori.dev",
    "https://www.romori.dev",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

api_router = APIRouter(
    prefix="/api/v1",
    responses={404: {"description": "Not found"}},
)

discord_router = APIRouter(
    prefix="/discord",
    tags=["discord"],
    responses={404: {"description": "Not found"}},
)

thread_router = APIRouter(
    prefix="/thread",
    tags=["thread"],
    responses={404: {"description": "Not found"}},
)

github_router = APIRouter(
    prefix="/github",
    tags=["github"],
    responses={404: {"description": "Not found"}},
)

favicon_path = "favicon.ico"

app.mount("/static", StaticFiles(directory="static"), name="static")


## TODO: Put username and password in .env
def get_current_username(credentials: HTTPBasicCredentials = Depends(security)):
    correct_username = secrets.compare_digest(credentials.username, DOCS_USERNAME)
    correct_password = secrets.compare_digest(credentials.password, DOCS_PASSWORD)
    if not (correct_username and correct_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Basic"},
        )
    return credentials.username


@app.get("/docs", include_in_schema=False)
async def get_documentation(username: str = Depends(get_current_username)):
    return get_swagger_ui_html(
        openapi_url="/openapi.json",
        title="Romori API Docs",
        swagger_favicon_url="/static/favicon.ico",
    )


@app.get("/openapi.json", include_in_schema=False)
async def openapi(username: str = Depends(get_current_username)):
    return get_openapi(title="FastAPI", version="0.1.0", routes=app.routes)


@thread_router.post("/login", dependencies=[Depends(RateLimiter(times=10, minutes=1))])
def get_thread_id(login_id: str) -> str:
    api = DiscordApi()
    thread_id = api.get_thread_id_by_login_id(login_id)
    analytics.track("chat_logged_in")
    return thread_id


@thread_router.get("/key", dependencies=[Depends(RateLimiter(times=10, minutes=1))])
def get_login_id(thread_id: str) -> str:
    api = DiscordApi()
    return api.get_encrypted_key_by_thread_id(thread_id)


def format_visitor_info(data: InitThreadData, login_id: str) -> str:
    """
    One "Label: value" line per detail, for the meta message in Discord:

        Login ID: 1SzAgLyE0jj
        Name: Ada
        Email: ada@example.com
        Page: https://romori.dev/
        Time zone: Europe/Stockholm

    The browser's details arrive as a JSON object in `meta`; keys such as
    "timeZone" become "Time zone". Empty values are left out.
    """
    details: list[tuple[str, object]] = [
        ("Login ID", login_id),
        ("Name", data.name),
        ("Email", data.email),
        ("Phone", data.phone),
    ]
    try:
        browser = json.loads(data.meta) if data.meta else {}
    except ValueError:
        browser = {"Details": data.meta}
    if isinstance(browser, dict):
        details += [(label_for(key), value) for key, value in browser.items()]
    else:
        details.append(("Details", data.meta))

    return "\n".join(f"{label}: {value}" for label, value in details if value not in (None, ""))


def label_for(key: str) -> str:
    """Turns a key into a label: timeZone -> Time zone, userAgent -> User agent."""
    words = re.sub(r"(?<!^)(?=[A-Z])", " ", key).replace("_", " ").lower()
    return words[:1].upper() + words[1:]


@thread_router.post("/init", dependencies=[Depends(RateLimiter(times=5, hours=1))])
def init_conversation(data: InitThreadData) -> InitThreadResponse:
    # Start new thread
    api = DiscordApi()
    thread = api.start_thread(data.name)
    api.add_bot_to_thread(thread.id)

    ## Who the visitor is and where they came from, for Robin. Meta messages are
    ## hidden from the visitor's view of the conversation.
    login_id = api.get_encrypted_key_by_thread_id(thread.id)
    api.create_thread_message(
        message=format_visitor_info(data, login_id), thread_id=thread.id, meta=True
    )

    ## Initial message
    api.create_thread_message(message=data.message, thread_id=thread.id)

    analytics.track("chat_thread_created")
    return thread


def require_chat_thread(api: DiscordApi, thread_id: str) -> None:
    """Answers 404 unless thread_id is a conversation in the chat channel."""
    if not api.is_chat_thread(thread_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")


@thread_router.post(
    "/message", dependencies=[Depends(RateLimiter(times=30, minutes=1))]
)
def create_thread_message(data: MessageDataResponse):
    api = DiscordApi()
    require_chat_thread(api, data.thread_id)
    # Only the API itself posts meta messages (see /init), so a visitor can't
    # pass off their own text as the visitor details. `meta` is still accepted
    # for older clients, but ignored.
    result = api.create_thread_message(message=data.message, thread_id=data.thread_id)
    analytics.track("chat_message_relayed")
    return result


def require_message(api: DiscordApi, thread_id: str, message_id: str) -> dict:
    """
    A message the visitor can see in their conversation, or 404. The visitor
    details message counts as missing, as in GET /thread/messages.
    """
    require_chat_thread(api, thread_id)
    not_found = HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Message not found")
    if not DISCORD_ID.fullmatch(message_id):
        raise not_found
    try:
        message = api.get_message(thread_id, message_id)
    except requests.HTTPError as error:
        if error.response is not None and error.response.status_code == 404:
            raise not_found
        raise
    if not is_public_message(message):
        raise not_found
    return message


@thread_router.post("/edit", dependencies=[Depends(RateLimiter(times=30, minutes=1))])
def edit_thread_message(data: EditMessageData) -> Message:
    """Changes the text of one of the visitor's own messages."""
    api = DiscordApi()
    message = require_message(api, data.thread_id, data.message_id)
    # The bot posts every visitor message, so those are the visitor's own.
    if not (message.get("author") or {}).get("bot"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only your own messages can be edited")
    text = data.message.strip()
    # Discord's own limit, as for new messages.
    if not text or len(text) > 2000:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Messages are 1 to 2000 characters")
    edited = api.edit_message(data.thread_id, data.message_id, text)
    analytics.track("chat_message_edited")
    return Message(**edited)


@thread_router.post("/react", dependencies=[Depends(RateLimiter(times=30, minutes=1))])
def react_to_message(data: ReactionData) -> Message:
    """
    Sets the visitor's reaction to a message: one emoji, which replaces any
    earlier one, or "" to take it away.
    """
    unknown = HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Not an emoji Discord knows")
    if data.emoji and not is_emoji(data.emoji):
        raise unknown
    api = DiscordApi()
    message = require_message(api, data.thread_id, data.message_id)
    current = [r["emoji"]["name"] for r in message.get("reactions") or [] if r.get("me") and not r["emoji"].get("id")]
    if data.emoji and data.emoji not in current:
        try:
            api.add_reaction(data.thread_id, data.message_id, data.emoji)
        except requests.HTTPError as error:
            # Discord answers 400 for emoji it doesn't have yet.
            if error.response is not None and error.response.status_code == 400:
                raise unknown
            raise
    # Removed after adding, so an emoji Discord refuses leaves the old reaction.
    for emoji in current:
        if emoji != data.emoji:
            api.remove_reaction(data.thread_id, data.message_id, emoji)
    analytics.track("chat_reaction_set", {"emoji": data.emoji or "none"})
    return Message(**api.get_message(data.thread_id, data.message_id))


@thread_router.get("/stream", dependencies=[Depends(RateLimiter(times=20, minutes=1))])
async def stream_thread_messages(thread_id: str):
    """
    New messages in the conversation as Server-Sent Events, pushed as they're
    posted in Discord. See live.py for the events.
    """
    # The check calls Discord with requests, so it runs off the event loop.
    await run_in_threadpool(require_chat_thread, DiscordApi(), thread_id)
    return StreamingResponse(
        live.stream(thread_id),
        media_type="text/event-stream",
        # No caching or buffering along the way, so each event arrives at once.
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


# Counted per IP, so every tab and device on one network shares it. While
# replies can't be pushed live, each open chat polls 12 times a minute.
@thread_router.get(
    "/messages", dependencies=[Depends(RateLimiter(times=60, minutes=1))]
)
def get_thread_message(thread_id: str) -> list[Message]:
    api = DiscordApi()
    require_chat_thread(api, thread_id)
    messages = []
    # Meta messages hold the visitor's name, email and phone, for Robin only,
    # so they're always left out (see is_public_message).
    for raw in api.get_thread_messages(thread_id=thread_id):
        if not is_public_message(raw):
            continue
        try:
            messages.append(Message(**raw))
        except ValidationError as error:
            # One message Discord shapes differently shouldn't stop the whole
            # conversation from loading; it's left out and logged instead.
            # Only which fields were wrong: the message itself is the visitor's text.
            problems = [(".".join(map(str, item["loc"])), item["type"]) for item in error.errors()]
            log.warning("Skipped a chat message the API couldn't read: %s", problems)

    messages.sort(
        key=lambda x: datetime.strptime(x.timestamp, "%Y-%m-%dT%H:%M:%S.%f%z")
    )
    return messages


@github_router.get("/repos", dependencies=[Depends(RateLimiter(times=10, minutes=1))])
def get_gh_repos():
    api = GithubApi()
    return api.get_repos_with_languages()


## The CV, generated from the published content in Prismic. See cv/.
# Downloads are counted here rather than in the browser, so ad blockers can't hide them.
@api_router.get("/cv.pdf", dependencies=[Depends(RateLimiter(times=20, minutes=1))])
def get_cv_pdf(request: Request, via: str | None = None):
    pdf, filename = cv_service.get_cv()
    if not is_bot(request.headers.get("user-agent")):
        analytics.track("cv_downloaded", {"via": via if via in ("link", "terminal") else "direct"})
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'inline; filename="{filename}"',
            # Private, so Cloudflare doesn't answer repeat downloads itself
            # and every download reaches the API to be counted.
            "Cache-Control": "private, max-age=60",
        },
    )


## The site's own events, such as a visitor opening the terminal. See site_events.py.
@api_router.post(
    "/events",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(RateLimiter(times=60, minutes=1))],
)
def post_site_event(event: SiteEvent):
    properties = clean(event)
    if properties is None:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Unknown event")
    analytics.track(event.event, properties, source="site")


discord_router.include_router(thread_router)
api_router.include_router(discord_router)
api_router.include_router(github_router)
app.include_router(api_router)
