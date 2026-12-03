"use client";

import { useEffect, useState } from "react";

import { reportError } from "@/lib/analytics";
import { fetchRepos, type Repo } from "@/lib/api/github";

import { languageColor } from "@/lib/languageColors";

import { BoxedList, ExternalArrow } from "../Boxed";
import Window from "../Window";

type State = { status: "loading" } | { status: "error" } | { status: "ready"; repos: Repo[] };

/** Robin's public GitHub repositories, newest first, with a search box. */
export default function ReposApp() {
  const [state, setState] = useState<State>({ status: "loading" });
  const [query, setQuery] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetchRepos()
      .then((repos) => !cancelled && setState({ status: "ready", repos }))
      .catch((error) => {
        reportError(error, "repos_app");
        if (!cancelled) setState({ status: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const term = query.trim().toLowerCase();
  const repos =
    state.status === "ready"
      ? state.repos.filter((repo) =>
          [repo.name, repo.description ?? "", repo.language ?? ""].some((text) => text.toLowerCase().includes(term)),
        )
      : [];

  return (
    <Window app="repos">
      <div className="flex h-full flex-col bg-bg">
        <div className="shrink-0 border-b border-line px-4 py-3">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search repositories"
            aria-label="Search repositories"
            className="w-full rounded-md bg-white/[0.08] px-3 py-1.5 text-sm text-fg placeholder:text-faint outline-none focus:outline-2 focus:outline-accent/60"
          />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          {state.status === "loading" && <p className="text-sm text-muted">Loading repositories…</p>}

          {state.status === "error" && (
            <p className="text-sm text-muted">
              GitHub didn&apos;t answer.{" "}
              <button
                type="button"
                onClick={() => {
                  setState({ status: "loading" });
                  setAttempt((count) => count + 1);
                }}
                className="font-bold text-fg underline underline-offset-2 hover:text-accent"
              >
                Try again
              </button>
            </p>
          )}

          {state.status === "ready" &&
            (repos.length > 0 ? (
              <BoxedList>
                {repos.map((repo) => (
                  <RepoRow key={repo.id} repo={repo} />
                ))}
              </BoxedList>
            ) : (
              <p className="text-sm text-muted">No repositories match “{query}”.</p>
            ))}
        </div>
      </div>
    </Window>
  );
}

/**
 * One repository: name, description, a bar split by how much of the code is
 * in each language, and a colored chip per language.
 */
function RepoRow({ repo }: { repo: Repo }) {
  const languages = languageShares(repo);

  return (
    <li>
      <a
        href={repo.html_url}
        target="_blank"
        rel="noreferrer"
        className="flex items-start gap-3 px-3.5 py-3 transition-colors hover:bg-white/5 active:bg-white/10"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold break-words">{repo.name}</span>
          {repo.description && (
            <span className="mt-0.5 line-clamp-2 text-xs break-words text-muted">{repo.description}</span>
          )}

          {languages.length > 0 && (
            <>
              <span className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                {languages.map(({ name, share }) => (
                  <span key={name} style={{ width: `${share * 100}%`, background: languageColor(name) }} />
                ))}
              </span>
              <span className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                {languages.map(({ name, share }) => (
                  <span key={name} className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full" style={{ background: languageColor(name) }} aria-hidden="true" />
                    {name}
                    <span className="text-faint">{formatShare(share)}</span>
                  </span>
                ))}
              </span>
            </>
          )}

          <span className="mt-1.5 block text-xs text-faint">{details(repo)}</span>
        </span>
        <span className="shrink-0 pt-0.5 text-muted">
          <ExternalArrow />
        </span>
      </a>
    </li>
  );
}

/** Each language's share of the code, biggest first; tiny ones (under 1%) left out. */
function languageShares(repo: Repo): { name: string; share: number }[] {
  const entries = Object.entries(repo.languages ?? {});
  const total = entries.reduce((sum, [, bytes]) => sum + bytes, 0);
  if (total === 0) return repo.language ? [{ name: repo.language, share: 1 }] : [];
  return entries
    .map(([name, bytes]) => ({ name, share: bytes / total }))
    .filter(({ share }) => share >= 0.01)
    .sort((a, b) => b.share - a.share);
}

function formatShare(share: number): string {
  return share >= 0.995 ? "100%" : `${(share * 100).toFixed(share < 0.1 ? 1 : 0)}%`;
}

/** "★ 3 · updated 2026", leaving out what's missing. */
function details(repo: Repo): string {
  return [
    repo.stargazers_count > 0 ? `★ ${repo.stargazers_count}` : null,
    repo.fork ? "fork" : null,
    `updated ${repo.pushed_at.slice(0, 4)}`,
  ]
    .filter(Boolean)
    .join(" · ");
}
