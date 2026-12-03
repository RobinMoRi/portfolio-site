import type { RichTextField } from "@prismicio/client";

import type { HomeContent } from "./content";

function paragraphs(...texts: string[]): RichTextField {
  return texts.map((text) => ({ type: "paragraph", text, spans: [] })) as RichTextField;
}

/**
 * What the home page shows until the "home" document is published in Prismic.
 * Once it exists, Prismic wins field by field: an empty field falls back to
 * the value here.
 */
export const DEFAULT_HOME: HomeContent = {
  name: "Robin Moreno Rinding",
  headline: "Fullstack developer and AI engineer in Stockholm.",
  intro: paragraphs(
    "I build software, from firefighting drones to AI agents. I studied mechatronics and robotics at KTH, spent a few years in consulting, and have worked in startups and product teams since.",
    "Off the keyboard I run long distances, train, travel and look for good food.",
  ),
  location: "Stockholm, Sweden",
  avatar: { url: "/robin.png", alt: "Robin Moreno Rinding" },
  email: "robin.moreno.rinding@gmail.com",
  cvUrl:
    "https://drive.usercontent.google.com/uc?id=1PvwN_ImQx2JK-es-hp2kAd3qv87IHzLI&export=download",
  links: [
    { label: "GitHub", url: "https://github.com/RobinMoRi" },
    { label: "LinkedIn", url: "https://www.linkedin.com/in/romori/" },
  ],
  terminal: {
    greeting: [
      "Welcome to romori.dev. Type `help` to see what you can do here.",
    ],
    commands: [],
  },
  meta: {
    title: "Robin Moreno Rinding",
    description:
      "Fullstack developer and AI engineer in Stockholm. Projects, experience and a terminal with a few secrets.",
  },
};
