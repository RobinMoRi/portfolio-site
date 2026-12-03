import type { HomeContent } from "./content";

/**
 * Used until the "home" document is published in Prismic, and for any field
 * left empty there. These are only the contact details the old site already
 * had in its code. Text such as the headline and intro comes from Prismic
 * only: the headline falls back to the current job, and the intro stays
 * empty.
 */
export const DEFAULT_HOME: HomeContent = {
  name: "Robin Moreno Rinding",
  headline: "",
  intro: [],
  location: "",
  avatar: null,
  email: "robin.moreno.rinding@gmail.com",
  cvUrl:
    "https://drive.usercontent.google.com/uc?id=1PvwN_ImQx2JK-es-hp2kAd3qv87IHzLI&export=download",
  links: [
    { label: "GitHub", url: "https://github.com/RobinMoRi" },
    { label: "LinkedIn", url: "https://www.linkedin.com/in/romori/" },
  ],
  terminal: {
    greeting: ["Welcome to romori.dev. Type `help` to see what you can do here."],
    commands: [],
  },
  meta: {
    title: "Robin Moreno Rinding",
    description: "",
  },
};
