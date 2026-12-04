from typing import Any, Optional, List
from pydantic import BaseModel, field_validator
from datetime import datetime

import emoji as emoji_lib


def is_emoji(value: str) -> bool:
    """Whether the text is exactly one emoji, such as ❤️, 👍🏽 or 🏳️‍🌈."""
    return emoji_lib.is_emoji(value)


class ThreadMetadata(BaseModel):
    archived: bool
    archive_timestamp: datetime
    auto_archive_duration: int
    locked: bool
    create_timestamp: datetime
    invitable: bool


class Member(BaseModel):
    id: str
    user_id: str
    join_timestamp: datetime
    flags: int
    muted: bool
    mute_config: Optional[str]


class Thread(BaseModel):
    id: str
    type: int
    last_message_id: Optional[str]
    flags: int
    guild_id: str
    name: str
    parent_id: str
    rate_limit_per_user: int
    bitrate: int
    user_limit: int
    rtc_region: Optional[str]
    owner_id: str
    thread_metadata: ThreadMetadata
    message_count: int
    member_count: int
    total_message_sent: int
    member: Member


class InitThreadResponse(BaseModel):
    id: str
    name: str
    message_count: int


# TODO: add pydantic validators
class InitThreadData(BaseModel):
    name: str
    phone: str
    email: str
    message: str
    meta: str


class EditMessageData(BaseModel):
    thread_id: str
    message_id: str
    message: str


class ReactionData(BaseModel):
    thread_id: str
    message_id: str
    # One emoji, or "" to take the visitor's reaction away.
    emoji: str


class MessageDataResponse(BaseModel):
    message: str
    thread_id: str
    meta: Optional[bool] = False


# Discord leaves out fields it has no value for, and the set changes over
# time. Every field the chat doesn't need is optional with a default, so a
# missing one can't stop a conversation from loading.


class User(BaseModel):
    id: str
    username: str
    avatar: Optional[str] = None
    discriminator: str = "0"
    public_flags: int = 0
    flags: int = 0
    bot: Optional[bool] = False
    banner: Optional[str] = None
    accent_color: Optional[str] = None
    global_name: Optional[str] = None
    avatar_decoration_data: Optional[dict] = None
    banner_color: Optional[str] = None
    clan: Optional[str] = None


class Embed(BaseModel):
    # Discord's own link previews are "article", "link", "image" and so on.
    # Only bots post "rich" embeds, and the API's meta message is one.
    type: str = "rich"
    title: Optional[str] = None
    content_scan_version: Optional[int] = None


def is_public_message(message: dict[str, Any]) -> bool:
    """
    Whether the chat may show a Discord message. Meta messages carry the
    visitor's name, email and browser details for Robin, and the API posts
    them with a "rich" embed; they never reach the browser. Messages with no
    text, such as Discord's own thread notices, are left out too. A link
    preview (an embed Discord adds itself) doesn't hide a message.
    """
    if not message.get("content"):
        return False
    return not any((embed or {}).get("type", "rich") == "rich" for embed in message.get("embeds") or [])


class Reaction(BaseModel):
    emoji: str
    count: int
    # Whether the visitor reacted: visitors react through the bot, so this is
    # Discord's `me`. Everyone else who reacted is Robin.
    visitor: bool


class Message(BaseModel):
    id: str
    type: int
    content: str
    embeds: List[Embed]
    timestamp: str
    edited_timestamp: Optional[str]
    author: User
    reactions: List[Reaction] = []

    @field_validator("reactions", mode="before")
    @classmethod
    def from_discord(cls, value: Any) -> list:
        """Discord's reactions, minus custom server emoji, which the site can't show."""
        reactions = []
        for reaction in value or []:
            if "visitor" in reaction:
                reactions.append(reaction)
                continue
            emoji = reaction.get("emoji") or {}
            if emoji.get("id") or not emoji.get("name"):
                continue
            reactions.append({"emoji": emoji["name"], "count": reaction.get("count", 1), "visitor": bool(reaction.get("me"))})
        return reactions
