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
  /** Default size and spot of the window, until the visitor drags it. */
  window: { width: number; height: number; left: string; top: string };
};

export const APP_INFO: Record<AppId, AppInfo> = {
  about: {
    name: "About",
    icon: AboutIcon,
    window: { width: 620, height: 520, left: "calc(50% - 400px)", top: "5%" },
  },
  projects: {
    name: "Projects",
    icon: ProjectsIcon,
    window: { width: 720, height: 480, left: "calc(50% - 300px)", top: "9%" },
  },
  experience: {
    name: "Résumé",
    icon: ExperienceIcon,
    window: { width: 780, height: 500, left: "calc(50% - 360px)", top: "7%" },
  },
  repos: {
    name: "Repositories",
    icon: ReposIcon,
    window: { width: 640, height: 500, left: "calc(50% - 260px)", top: "8%" },
  },
  terminal: {
    name: "Terminal",
    icon: TerminalIcon,
    window: { width: 700, height: 430, left: "calc(50% - 220px)", top: "15%" },
  },
  messages: {
    name: "Messages",
    icon: MessagesIcon,
    window: { width: 420, height: 540, left: "calc(100% - 460px)", top: "4%" },
  },
  settings: {
    name: "Settings",
    icon: SettingsIcon,
    window: { width: 660, height: 460, left: "calc(50% - 330px)", top: "11%" },
  },
};
