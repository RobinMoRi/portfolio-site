/** "2025 – now", "2023 – 2024", or "2017" when it starts and ends the same year. */
export function formatPeriod(start: string | null, end: string | null): string {
  const startYear = start?.slice(0, 4);
  const endYear = end?.slice(0, 4);

  if (!startYear) return endYear ?? "";
  if (!endYear) return `${startYear} – now`;
  if (startYear === endYear) return startYear;
  return `${startYear} – ${endYear}`;
}

/** Whole years since the earliest date, for the terminal's `neofetch`. */
export function yearsSince(date: string | null): number | null {
  if (!date) return null;
  const ms = Date.now() - new Date(date).getTime();
  return Math.max(0, Math.floor(ms / (365.25 * 24 * 60 * 60 * 1000)));
}
