"use client";

import { useEffect, useState } from "react";

import { fetchRepos, type Repo } from "@/lib/api/github";

import { BoxedList, BoxedRow, ExternalArrow } from "../Boxed";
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
      .catch(() => !cancelled && setState({ status: "error" }));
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
                  <BoxedRow
                    key={repo.id}
                    href={repo.html_url}
                    title={<span className="font-bold">{repo.name}</span>}
                    subtitle={
                      <>
                        {repo.description && <span className="block truncate">{repo.description}</span>}
                        <span className="block text-faint">{details(repo)}</span>
                      </>
                    }
                    suffix={<ExternalArrow />}
                  />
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

/** "TypeScript · ★ 3 · updated 2026", leaving out what's missing. */
function details(repo: Repo): string {
  return [
    repo.language,
    repo.stargazers_count > 0 ? `★ ${repo.stargazers_count}` : null,
    repo.fork ? "fork" : null,
    `updated ${repo.pushed_at.slice(0, 4)}`,
  ]
    .filter(Boolean)
    .join(" · ");
}
