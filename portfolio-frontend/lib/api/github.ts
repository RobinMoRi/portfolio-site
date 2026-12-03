import { fetchJson, paths } from "./api";

export type Repo = {
  id: number;
  name: string;
  description: string | null;
  html_url: string;
  created_at: string;
  pushed_at: string;
  language: string | null;
  stargazers_count: number;
  fork: boolean;
  /** Bytes of code per language, from the API. */
  languages?: Record<string, number>;
};

/** Public repositories, newest first. Used by the Repositories app and the terminal's `repos`. */
export async function fetchRepos(): Promise<Repo[]> {
  const repos = await fetchJson<Repo[]>(paths.repos);

  return repos
    .filter((repo) => repo.name !== "RobinMoRi")
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}
