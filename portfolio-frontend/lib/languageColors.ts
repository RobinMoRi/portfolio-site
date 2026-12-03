// Colors per programming language, from the old site's repo cards. Languages
// missing here get DEFAULT_LANGUAGE_COLOR.

const COLORS: Record<string, string> = {
  javascript: "#F7DF1E",
  typescript: "#3178C6",
  python: "#3776AB",
  java: "#007396",
  c: "#A8B9CC",
  "c++": "#00599C",
  "c#": "#239120",
  go: "#00ADD8",
  rust: "#DEA584",
  ruby: "#CC342D",
  php: "#777BB4",
  swift: "#FA7343",
  kotlin: "#0095D5",
  dart: "#00B4AB",
  scala: "#DC322F",
  r: "#276DC3",
  julia: "#9558B2",
  matlab: "#E16737",
  haskell: "#5E5086",
  elixir: "#4B275F",
  lua: "#000080",
  html: "#E34F26",
  css: "#1572B6",
  scss: "#CF649A",
  sass: "#CF649A",
  less: "#1D365D",
  vue: "#42B883",
  svelte: "#FF3E00",
  astro: "#FF5A03",
  "jupyter notebook": "#DA5B0B",
  shell: "#89E051",
  bash: "#4EAA25",
  powershell: "#012456",
  dockerfile: "#2496ED",
  makefile: "#427819",
  jinja: "#A52A22",
  "vba": "#945DB7",
  "visual basic .net": "#945DB7",
  sql: "#E38C00",
  "pl/sql": "#D33682",
  markdown: "#083FA1",
  yaml: "#CB171E",
  json: "#292929",
  graphql: "#E10098",
  latex: "#008080",
  tex: "#008080",
  nix: "#7EBA9C",
  solidity: "#363636",
};

export const DEFAULT_LANGUAGE_COLOR = "#8a8a8a";

export function languageColor(language: string): string {
  return COLORS[language.toLowerCase()] ?? DEFAULT_LANGUAGE_COLOR;
}
