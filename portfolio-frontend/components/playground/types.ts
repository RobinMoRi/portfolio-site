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

// ── Apps and windows ───────────────────────────────────────────────────

/** Every app that opens in a window, in dock order. */
export const APPS = ["about", "projects", "experience", "repos", "terminal", "messages", "settings"] as const;

export type AppId = (typeof APPS)[number];

export type WindowState = {
  open: boolean;
  /** Stacking order; the highest is in front. */
  z: number;
  /** Position in pixels after the visitor drags it; null keeps the default spot. */
  position: { x: number; y: number } | null;
  /** Size in pixels after the visitor resizes it; null keeps the default size. */
  size: { width: number; height: number } | null;
  maximized: boolean;
};

export type Windows = Record<AppId, WindowState>;

// ── Accent colours ─────────────────────────────────────────────────────
// GNOME's accent colours, plus the Arch Linux blue as the default.

export const ACCENTS = {
  arch: "#1793d1",
  blue: "#3584e4",
  teal: "#2190a4",
  green: "#3a944a",
  yellow: "#c88800",
  orange: "#ed5b00",
  red: "#e62d42",
  pink: "#d56199",
  purple: "#9141ac",
  slate: "#6f8396",
} as const;

export type Accent = keyof typeof ACCENTS;

export const ACCENT_NAMES = Object.keys(ACCENTS) as Accent[];

// ── Actions ────────────────────────────────────────────────────────────

/** What the dock, windows, terminal and key shortcuts can do on the page. */
export type PlaygroundActions = {
  windows: Windows;
  focused: AppId | null;
  openApp: (app: AppId) => void;
  closeApp: (app: AppId) => void;
  focusApp: (app: AppId) => void;
  moveWindow: (app: AppId, position: { x: number; y: number }) => void;
  resizeWindow: (app: AppId, position: { x: number; y: number }, size: { width: number; height: number }) => void;
  toggleMaximize: (app: AppId) => void;

  openTerminal: (via: "keyboard" | "button") => void;
  closeTerminal: () => void;
  openChat: (via: "button" | "terminal", draft?: string) => void;
  chatDraft: string;

  launchDrone: () => void;
  toggleCruise: () => boolean;
  cruise: boolean;
  crash: () => void;
  setAccent: (accent: Accent) => void;
  accent: Accent;
};
