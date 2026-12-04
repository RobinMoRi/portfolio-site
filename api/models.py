from typing import Any, Optional, List
from pydantic import BaseModel, field_validator
from datetime import datetime

# The reactions a visitor can pick, one per message. A fixed set, so the API
# never has to tell an emoji from any other text.
REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"]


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
    # One of REACTIONS, or "" to take the visitor's reaction away.
    emoji: str


class MessageDataResponse(BaseModel):
    message: str
    thread_id: str
    meta: Optional[bool] = False


class User(BaseModel):
    id: str
    username: str
    avatar: Optional[str]
    discriminator: str
    public_flags: int
    flags: int
    bot: Optional[bool] = False
    banner: Optional[str]
    accent_color: Optional[str]
    global_name: Optional[str]
    avatar_decoration_data: Optional[dict]
    banner_color: Optional[str]
    clan: Optional[str]


class Embed(BaseModel):
    type: str
    title: Optional[str]
    content_scan_version: Optional[int]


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
