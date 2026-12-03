import type { AppId } from "../playground/types";

import {
  AboutIcon,
  ExperienceIcon,
  MessagesIcon,
  ProjectsIcon,
  ReposIcon,
  SettingsIcon,
  TerminalIcon,
} from "./AppIcons";

type AppInfo = {
  name: string;
  icon: (props: { className?: string }) => React.JSX.Element;
  /**
   * Default size and spot of the window, until the visitor drags or resizes
   * it. Window.tsx shrinks it to fit smaller screens and keeps it on screen.
   */
  window: { width: number; height: number; left: string; top: string };
};

export const APP_INFO: Record<AppId, AppInfo> = {
  about: {
    name: "About",
    icon: AboutIcon,
    window: { width: 640, height: 760, left: "calc(50% - 400px)", top: "3%" },
  },
  projects: {
    name: "Projects",
    icon: ProjectsIcon,
    window: { width: 760, height: 640, left: "calc(50% - 320px)", top: "6%" },
  },
  experience: {
    name: "Résumé",
    icon: ExperienceIcon,
    window: { width: 820, height: 680, left: "calc(50% - 380px)", top: "4%" },
  },
  repos: {
    name: "Repositories",
    icon: ReposIcon,
    window: { width: 680, height: 660, left: "calc(50% - 280px)", top: "5%" },
  },
  terminal: {
    name: "Terminal",
    icon: TerminalIcon,
    window: { width: 760, height: 540, left: "calc(50% - 240px)", top: "10%" },
  },
  messages: {
    name: "Messages",
    icon: MessagesIcon,
    window: { width: 440, height: 680, left: "calc(100% - 470px)", top: "3%" },
  },
  settings: {
    name: "Settings",
    icon: SettingsIcon,
    window: { width: 680, height: 560, left: "calc(50% - 340px)", top: "8%" },
  },
};
