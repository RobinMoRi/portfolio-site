import { fetchJson, paths } from "./api";

export type Repo = {
  id: number;
  name: string;
  description: string | null;
  html_url: string;
  created_at: string;
};

/** Public repositories, newest first. Used by the terminal's `repos` command. */
export async function fetchRepos(): Promise<Repo[]> {
  const repos = await fetchJson<Repo[]>(paths.repos);

  return repos
    .filter((repo) => repo.name !== "RobinMoRi")
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}
