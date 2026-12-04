import * as prismic from "@prismicio/client";

import { getSiteContent, type Experience, type Project } from "@/lib/content";
import { formatPeriod } from "@/lib/format";
import { absoluteUrl, CV_PATH } from "@/lib/site";

// /llms.txt (https://llmstxt.org): the site's content as plain Markdown, for
// AI assistants that can't run the desktop's JavaScript. All text comes from
// Prismic, like the page's. Rebuilt with the page: on a publish, or hourly.
export const revalidate = 3600;

export async function GET() {
  const { home, aboutText, work, education, projects } = await getSiteContent();

  const lines = [
    `# ${home.name || home.meta.title}`,
    "",
    `> ${home.meta.description}`,
    "",
    ...aboutText.flatMap((paragraph) => [paragraph, ""]),
    "## Links",
    "",
    `- [${home.meta.title}](${absoluteUrl("/")})`,
    `- [CV (PDF)](${absoluteUrl(CV_PATH)})`,
    ...home.links.map((link) => `- [${link.label}](${link.url})`),
    ...section("Work", work.map(experienceLine)),
    ...section("Education", education.map(experienceLine)),
    ...section("Projects", projects.map(projectLine)),
  ];

  return new Response(`${lines.join("\n").trim()}\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

/** A heading and its list, or nothing when the list is empty. */
function section(title: string, items: string[]): string[] {
  return items.length ? ["", `## ${title}`, "", ...items] : [];
}

/** "- Title, Org (2023 – now): summary. Skills: a, b" */
function experienceLine(item: Experience): string {
  const name = [item.title, item.org].filter(Boolean).join(", ");
  const skills = item.skills.length ? ` Skills: ${item.skills.join(", ")}.` : "";
  return `- ${name}${period(item)}${notes(item)}${skills}`;
}

/** "- [Title](first link) (2024): summary" */
function projectLine(item: Project): string {
  const url = item.links[0]?.url;
  const name = url ? `[${item.title}](${url})` : item.title;
  return `- ${name}${period(item)}${notes(item)}`;
}

function period(item: { start: string | null; end: string | null }): string {
  const text = formatPeriod(item.start, item.end);
  return text ? ` (${text})` : "";
}

/** The summary, or else the first paragraph of the description. */
function notes(item: { summary: string; description: prismic.RichTextField }): string {
  const text = item.summary || prismic.asText(item.description).split("\n")[0] || "";
  return text ? `: ${text}` : "";
}
