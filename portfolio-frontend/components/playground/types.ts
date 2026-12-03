import type { LinkItem, TerminalCommand } from "@/lib/content";

/** Plain data the terminal needs. Built on the server from the Prismic content. */
export type TerminalData = {
  name: string;
  headline: string;
  intro: string[];
  location: string;
  email: string;
  cvUrl: string;
  links: LinkItem[];
  greeting: string[];
  customCommands: TerminalCommand[];
  firstJobStart: string | null;
  work: TerminalEntry[];
  education: TerminalEntry[];
  projects: TerminalEntry[];
};

export type TerminalEntry = {
  id: string;
  title: string;
  org: string;
  period: string;
  active: boolean;
  summary: string;
  text: string[];
  skills: string[];
  links: LinkItem[];
};

export const SECTIONS = ["now", "work", "experience", "contact"] as const;

export type Section = (typeof SECTIONS)[number];

export type Accent = "ember" | "matrix" | "ocean" | "mono" | "sakura";

export const ACCENTS: Accent[] = ["ember", "matrix", "ocean", "mono", "sakura"];

/** What the terminal, buttons and key shortcuts can trigger on the page. */
export type PlaygroundActions = {
  openTerminal: (via: "keyboard" | "button") => void;
  closeTerminal: () => void;
  openChat: (via: "button" | "terminal", draft?: string) => void;
  launchDrone: () => void;
  toggleCruise: () => boolean;
  crash: () => void;
  setAccent: (accent: Accent) => void;
  accent: Accent;
  section: Section;
  showSection: (section: Section) => void;
};
