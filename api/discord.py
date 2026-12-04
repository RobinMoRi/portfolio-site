from models import Thread
import requests
import os
import re
import string
import time
from urllib.parse import quote

BASE62_ALPHABET = string.digits + string.ascii_letters

# Seconds to wait for Discord. Without a limit, a hung call would hold its
# request (or a visitor's live stream) open indefinitely; this way it fails
# and shows up in error tracking.
TIMEOUT = 10

# Discord IDs are numbers of up to 20 digits.
DISCORD_ID = re.compile(r"[0-9]{1,20}")

# Threads already found in the chat channel. A thread never moves to another
# channel, so each one is looked up in Discord only once per process.
_chat_threads: set[str] = set()


class DiscordApi:
    def __init__(self):
        self.channel_id = os.getenv("DISCORD_CHANNEL_ID")
        self.auth_token = os.getenv("DISCORD_AUTH_TOKEN")
        self.bot_id = os.getenv("DISCORD_BOT_ID")
        self.headers = {
            "Authorization": f"Bot {self.auth_token}",
            "Accept": "*/*",
            "Content-Type": "application/json",
        }

    def start_thread(self, name: str) -> Thread:
        res = requests.post(
            url=f"https://discord.com/api/v10/channels/{self.channel_id}/threads",
            json={
                "name": name,
                "auto_archive_duration": 10080,
            },
            headers=self.headers,
            timeout=TIMEOUT,
        )
        res.raise_for_status()
        return Thread(**res.json())

    def add_bot_to_thread(self, thread_id: str):
        res = requests.put(
            url=f"https://discord.com/api/v10/channels/{thread_id}/thread-members/{self.bot_id}",
            headers=self.headers,
            timeout=TIMEOUT,
        )
        res.raise_for_status()

    def create_thread_message(self, message: str, thread_id: str, meta=False):
        data = {
            "content": message,
        }
        if meta:
            data.setdefault("embeds", [{"title": "Meta"}])
        res = requests.post(
            url=f"https://discord.com/api/v10/channels/{thread_id}/messages",
            json=data,
            headers=self.headers,
            timeout=TIMEOUT,
        )
        res.raise_for_status()
        return res.json()

    def is_chat_thread(self, thread_id: str) -> bool:
        """
        Whether thread_id is a conversation in the chat channel. The browser
        sends the thread ID, so without this check the chat's endpoints would
        read from and post to any channel the bot can see. The pattern also
        keeps the ID from changing the path of the Discord URL it goes into.
        """
        if not DISCORD_ID.fullmatch(thread_id):
            return False
        if thread_id in _chat_threads:
            return True
        res = requests.get(
            url=f"https://discord.com/api/v10/channels/{thread_id}",
            headers=self.headers,
            timeout=TIMEOUT,
        )
        # Not found, or a channel the bot can't see. Rate limits and Discord
        # being down still raise, as before.
        if 400 <= res.status_code < 500 and res.status_code != 429:
            return False
        res.raise_for_status()
        if res.json().get("parent_id") != self.channel_id:
            return False
        _chat_threads.add(thread_id)
        return True

    def get_thread_messages(self, thread_id: str):
        res = requests.get(
            url=f"https://discord.com/api/v10/channels/{thread_id}/messages",
            headers=self.headers,
            timeout=TIMEOUT,
        )
        res.raise_for_status()
        return res.json()

    def get_message(self, thread_id: str, message_id: str):
        res = requests.get(
            url=f"https://discord.com/api/v10/channels/{thread_id}/messages/{message_id}",
            headers=self.headers,
            timeout=TIMEOUT,
        )
        res.raise_for_status()
        return res.json()

    def edit_message(self, thread_id: str, message_id: str, content: str):
        res = requests.patch(
            url=f"https://discord.com/api/v10/channels/{thread_id}/messages/{message_id}",
            json={"content": content},
            headers=self.headers,
            timeout=TIMEOUT,
        )
        res.raise_for_status()
        return res.json()

    def add_reaction(self, thread_id: str, message_id: str, emoji: str):
        self._react("PUT", thread_id, message_id, emoji)

    def remove_reaction(self, thread_id: str, message_id: str, emoji: str):
        self._react("DELETE", thread_id, message_id, emoji)

    def _react(self, method: str, thread_id: str, message_id: str, emoji: str):
        url = (
            f"https://discord.com/api/v10/channels/{thread_id}/messages/{message_id}"
            f"/reactions/{quote(emoji, safe='')}/@me"
        )
        res = requests.request(method, url, headers=self.headers, timeout=TIMEOUT)
        # Discord allows about one reaction change per quarter second, so
        # swapping a reaction (remove, then add) can hit its limit once.
        if res.status_code == 429:
            time.sleep(min(float(res.json().get("retry_after", 1)), 2))
            res = requests.request(method, url, headers=self.headers, timeout=TIMEOUT)
        res.raise_for_status()

    def get_encrypted_key_by_thread_id(self, thread_id: str):
        num = int(thread_id)  # Convert string to integer (base-10)
        if num == 0:
            return BASE62_ALPHABET[0]

        base62 = []
        base = len(BASE62_ALPHABET)  # Base-62

        while num > 0:
            num, remainder = divmod(num, base)
            base62.append(BASE62_ALPHABET[remainder])

        return "".join(reversed(base62))

    def get_thread_id_by_login_id(self, login_id: str):
        base = len(BASE62_ALPHABET)
        num = 0

        for char in login_id:
            num = num * base + BASE62_ALPHABET.index(char)

        return str(num)
