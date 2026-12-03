import logging
import os
import threading
import time
from concurrent.futures import ThreadPoolExecutor

import analytics
import requests

log = logging.getLogger(__name__)

GITHUB_API = "https://api.github.com"

# The repository list with languages changes rarely, and building it takes one
# GitHub call per repository, so it's kept for an hour.
CACHE_SECONDS = 60 * 60
_cache: dict = {"at": 0.0, "repos": None}
# One refresh at a time: a visitor who asks during a refresh waits for it
# instead of starting another one.
_refresh_lock = threading.Lock()

# keep_cache_warm refreshes the list this long before the cache runs out, so a
# visitor never waits on GitHub, not even right after a deploy.
REFRESH_SECONDS = CACHE_SECONDS - 5 * 60
RETRY_SECONDS = 60


def keep_cache_warm(stop: threading.Event) -> None:
    """
    Fills the repository cache at startup, then refreshes it before it
    expires. Runs in a background thread until `stop` is set.
    """
    while not stop.is_set():
        try:
            GithubApi().refresh()
            wait = REFRESH_SECONDS
        except Exception:
            log.exception("Couldn't load the repository list from GitHub; retrying in a minute")
            wait = RETRY_SECONDS
        stop.wait(wait)


class GithubApi:
    def __init__(self):
        self.auth_token = os.getenv("VITE_GITHUB_API_TOKEN")
        self.headers = {
            "accept": "application/vnd.github+json",
            "authorization": f"Bearer {self.auth_token}",
            "X-GitHub-Api-Version": "2022-11-28",
        }

    def _get(self, url: str):
        res = requests.get(url=url, headers=self.headers, timeout=10)
        res.raise_for_status()
        return res.json()

    def get_repos(self):
        # Only public repositories the token's owner owns: the token can see
        # private ones too, and this list is shown on the site.
        return self._get(
            f"{GITHUB_API}/user/repos"
            "?visibility=public&affiliation=owner&sort=created&per_page=100"
        )

    def get_repos_with_languages(self):
        """The public repositories, each with a `languages` map of bytes per language."""
        if _is_fresh():
            return _cache["repos"]
        with _refresh_lock:
            # Another request may have refreshed the list while this one waited.
            if _is_fresh():
                return _cache["repos"]
            return self._load()

    def refresh(self):
        """Loads the list from GitHub now, even if the cache is still fresh."""
        with _refresh_lock:
            return self._load()

    def _load(self):
        started = time.perf_counter()
        repos = self.get_repos()
        with ThreadPoolExecutor(max_workers=8) as pool:
            languages = list(pool.map(self._languages_of, repos))
        for repo, langs in zip(repos, languages):
            repo["languages"] = langs

        _cache.update(at=time.time(), repos=repos)
        analytics.track(
            "github_repos_loaded",
            {
                "repos": len(repos),
                "without_languages": sum(1 for langs in languages if not langs),
                "duration_ms": round((time.perf_counter() - started) * 1000),
            },
        )
        return repos

    def _languages_of(self, repo: dict) -> dict:
        # The URL comes from GitHub's own response, never from a visitor, and
        # must point at GitHub's API before the token is sent along.
        url = repo.get("languages_url", "")
        if not url.startswith(f"{GITHUB_API}/repos/"):
            return {}
        try:
            return self._get(url)
        except requests.RequestException as error:
            log.warning("Couldn't load the languages of %s: %s", repo.get("name"), error)
            return {}


def _is_fresh() -> bool:
    return _cache["repos"] is not None and time.time() - _cache["at"] < CACHE_SECONDS
