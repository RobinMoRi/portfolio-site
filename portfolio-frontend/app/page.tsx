import * as prismic from "@prismicio/client";

import Playground from "@/components/playground/Playground";
import type { TerminalData, TerminalEntry } from "@/components/playground/types";
import Stage from "@/components/stage/Stage";
import { getSiteContent, type Experience, type Project, type SiteContent } from "@/lib/content";
import { formatPeriod } from "@/lib/format";

// Rebuild the page at least hourly, in case a Prismic webhook call is missed.
export const revalidate = 3600;

export default async function Home() {
  const content = await getSiteContent();

  return (
    <Playground data={toTerminalData(content)}>
      <Stage content={content} />
    </Playground>
  );
}

/** The terminal runs in the browser, so it gets plain text instead of Prismic fields. */
function toTerminalData({ home, work, education, projects }: SiteContent): TerminalData {
  const starts = work.map((job) => job.start).filter((start): start is string => Boolean(start));

  return {
    name: home.name,
    headline: home.headline,
    intro: home.intro.map((block) => ("text" in block ? block.text : "")).filter(Boolean),
    location: home.location,
    email: home.email,
    cvUrl: home.cvUrl,
    links: home.links,
    greeting: home.terminal.greeting,
    customCommands: home.terminal.commands,
    firstJobStart: starts.sort()[0] ?? null,
    work: work.map(fromExperience),
    education: education.map(fromExperience),
    projects: projects.map(fromProject),
  };
}

function fromExperience(item: Experience): TerminalEntry {
  return {
    id: item.id,
    title: item.title,
    org: item.org,
    period: formatPeriod(item.start, item.end),
    active: item.active,
    summary: item.summary,
    text: paragraphs(item.description),
    skills: item.skills,
    links: [],
  };
}

function fromProject(item: Project): TerminalEntry {
  return {
    id: item.id,
    title: item.title,
    org: "",
    period: formatPeriod(item.start, item.end),
    active: false,
    summary: item.summary,
    text: paragraphs(item.description),
    skills: [],
    links: item.links,
  };
}

function paragraphs(field: prismic.RichTextField): string[] {
  return field.map((block) => ("text" in block ? block.text : "")).filter(Boolean);
}
