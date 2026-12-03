import type { HomeContent } from "./content";

/**
 * What the site uses for any Home field left empty in Prismic. Personal
 * details all come from Prismic, so they're empty here and the site leaves
 * them out. Only the terminal's greeting has a default, because it's part of
 * the interface rather than content about Robin.
 */
export const DEFAULT_HOME: HomeContent = {
  name: "",
  headline: "",
  location: "",
  avatar: null,
  email: "",
  cvUrl: "",
  links: [],
  terminal: {
    greeting: ["Welcome to romori.dev. Type `help` to see what you can do here."],
    commands: [],
  },
  meta: {
    title: "",
    description: "",
  },
};
