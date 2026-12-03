import * as prismic from "@prismicio/client";

import { createClient } from "@/prismicio";

import { paths } from "./api/api";
import { DEFAULT_HOME } from "./defaults";
import { lookUpPlaces, placeKey, type GeoPoint } from "./place";

// What the page renders. Prismic documents are mapped into these shapes in
// one place, so the components don't need to know Prismic's field types.

export type LinkItem = { label: string; url: string };

export type TerminalCommand = {
  command: string;
  lines: string[];
  hidden: boolean;
};

export type HomeContent = {
  name: string;
  headline: string;
  location: string;
  /** Null until an avatar is uploaded to the Home document. */
  avatar: prismic.FilledImageFieldImage | null;
  email: string;
  cvUrl: string;
  links: LinkItem[];
  terminal: { greeting: string[]; commands: TerminalCommand[] };
  meta: { title: string; description: string };
};

export type Experience = {
  id: string;
  kind: "work" | "education";
  title: string;
  org: string;
  start: string | null;
  end: string | null;
  active: boolean;
  description: prismic.RichTextField;
  summary: string;
  skills: string[];
  /** Where the job or school was, if a map point is set in Prismic. */
  location: (GeoPoint & { place: string | null }) | null;
};

export type Project = {
  id: string;
  title: string;
  start: string | null;
  end: string | null;
  description: prismic.RichTextField;
  summary: string;
  image: prismic.FilledImageFieldImage | null;
  links: LinkItem[];
};

export type SiteContent = {
  home: HomeContent;
  /** Slices of the AboutMe page: the about text. */
  about: prismic.Content.AboutmeDocumentDataSlicesSlice[];
  /** The same text as plain paragraphs, for the terminal. */
  aboutText: string[];
  /** Slices of the footercontent page: how the site is built. */
  colophon: prismic.Content.FootercontentDocumentDataSlicesSlice[];
  work: Experience[];
  education: Experience[];
  projects: Project[];
};

/** Fetches everything the home page needs from Prismic. */
export async function getSiteContent(): Promise<SiteContent> {
  const client = createClient();

  const [home, about, colophon, experiences, projects] = await Promise.all([
    getHome(client),
    getSingleOrNull(() => client.getSingle("aboutme")),
    getSingleOrNull(() => client.getSingle("footercontent")),
    client.getAllByType("reusableexperience"),
    client.getAllByType("sideproject"),
  ]);
  const aboutSlices = about?.data.slices ?? [];

  const mappedExperiences = await withPlaceNames(experiences.map(toExperience).sort(byMostRecent));
  const work = mappedExperiences.filter((item) => item.kind === "work");
  const current = work.find((item) => item.active);

  // Without a headline in Prismic, the current job is the headline.
  const headline = home.headline || (current ? `${current.title} at ${current.org}` : "");

  return {
    home: {
      ...home,
      headline,
      meta: {
        title: home.meta.title || home.name || "romori.dev",
        description: home.meta.description || headline,
      },
    },
    about: aboutSlices,
    aboutText: aboutSlices.flatMap((slice) => toLines(slice.primary.textblock)).filter(Boolean),
    colophon: colophon?.data.slices ?? [],
    work,
    education: mappedExperiences.filter((item) => item.kind === "education"),
    projects: projects.map(toProject).sort(byMostRecent),
  };
}

/** A single document that may not be published yet. */
async function getSingleOrNull<T>(fetchDocument: () => Promise<T>): Promise<T | null> {
  try {
    return await fetchDocument();
  } catch (error) {
    if (error instanceof prismic.NotFoundError) return null;
    throw error;
  }
}

/** Only the Home document's details, for pages that need nothing else, such as the link preview image. */
export async function getHomeContent(): Promise<HomeContent> {
  return getHome(createClient());
}

/**
 * The site-wide details from the Home document. A field left empty, or a
 * missing document, falls back to lib/defaults.ts, which leaves personal
 * details out.
 */
async function getHome(
  client: ReturnType<typeof createClient>,
): Promise<HomeContent> {
  let document: prismic.Content.HomeDocument;

  try {
    document = await client.getSingle("home");
  } catch (error) {
    if (error instanceof prismic.NotFoundError) return DEFAULT_HOME;
    throw error;
  }

  const data = document.data;
  const links = data.links
    .map((item) => ({ label: item.label ?? "", url: prismic.asLink(item.url) ?? "" }))
    .filter((item) => item.label && item.url);

  return {
    name: data.name || DEFAULT_HOME.name,
    headline: data.headline || DEFAULT_HOME.headline,
    location: data.location || DEFAULT_HOME.location,
    avatar: prismic.isFilled.image(data.avatar) ? data.avatar : DEFAULT_HOME.avatar,
    email: data.email || DEFAULT_HOME.email,
    // Generated from the content in Prismic by the API. The PDF uploaded to
    // Home's CV field is no longer used.
    cvUrl: paths.cv,
    links: links.length > 0 ? links : DEFAULT_HOME.links,
    terminal: {
      greeting: prismic.isFilled.richText(data.terminal_greeting)
        ? toLines(data.terminal_greeting)
        : DEFAULT_HOME.terminal.greeting,
      commands: data.terminal_commands
        .filter((item) => item.command)
        .map((item) => ({
          command: (item.command ?? "").trim().toLowerCase(),
          lines: toLines(item.output),
          hidden: item.hidden,
        })),
    },
    meta: {
      title: data.meta_title || DEFAULT_HOME.meta.title,
      description: data.meta_description || DEFAULT_HOME.meta.description,
    },
  };
}

function toExperience(document: prismic.Content.ReusableexperienceDocument): Experience {
  const data = document.data;

  return {
    id: document.uid,
    kind: document.tags.includes("education") ? "education" : "work",
    title: data.title ?? "",
    org: data.institute ?? "",
    start: data.start,
    end: data.end,
    active: data.active || (data.start !== null && data.end === null),
    description: data.description,
    summary: firstSentence(prismic.asText(data.description)),
    skills: data.skills.map((item) => item.skill ?? "").filter(Boolean),
    location: prismic.isFilled.geoPoint(data.location)
      ? { lat: data.location.latitude, lng: data.location.longitude, place: null }
      : null,
  };
}

/** Adds a place name, such as "Södermalm, Stockholm", to each location. */
async function withPlaceNames(items: Experience[]): Promise<Experience[]> {
  const points = items.flatMap((item) => (item.location ? [item.location] : []));
  const names = await lookUpPlaces(points);
  return items.map((item) =>
    item.location
      ? { ...item, location: { ...item.location, place: names.get(placeKey(item.location)) ?? null } }
      : item,
  );
}

function toProject(document: prismic.Content.SideprojectDocument): Project {
  const data = document.data;
  const urls = data.externalurls
    .map((item) => prismic.asLink(item.externalurl))
    .filter((url): url is string => Boolean(url));
  const hosts = urls.map(hostname);
  // Two links to the same site get the last part of their path too, e.g. gitlab.com/gobuddy.
  const links = urls.map((url, index) => ({
    label: hosts.indexOf(hosts[index]) !== hosts.lastIndexOf(hosts[index])
      ? `${hosts[index]}/${lastPathSegment(url)}`
      : hosts[index],
    url,
  }));

  return {
    id: document.uid,
    title: data.title ?? "",
    start: data.start,
    end: data.end,
    description: data.description,
    summary: firstSentence(prismic.asText(data.description)),
    image: prismic.isFilled.image(data.image) ? data.image : null,
    links,
  };
}

/** Ongoing items first, then by start date, newest first. */
function byMostRecent(
  a: { start: string | null; end: string | null },
  b: { start: string | null; end: string | null },
) {
  if (a.end === null && b.end !== null) return -1;
  if (a.end !== null && b.end === null) return 1;
  return (b.start ?? "").localeCompare(a.start ?? "");
}

/** One string per paragraph or preformatted block. */
function toLines(field: prismic.RichTextField): string[] {
  return field.map((block) => ("text" in block ? block.text : ""));
}

function firstSentence(text: string): string {
  // A sentence ends at . ! or ? followed by a capital letter, so "Jan. 2017" doesn't end one.
  const match = text.match(/^.+?[.!?](?=\s+["A-ZÅÄÖ]|\s*$)/);
  return (match ? match[0] : text).trim();
}

function hostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function lastPathSegment(url: string): string {
  try {
    return new URL(url).pathname.split("/").filter(Boolean).pop() ?? "";
  } catch {
    return "";
  }
}
