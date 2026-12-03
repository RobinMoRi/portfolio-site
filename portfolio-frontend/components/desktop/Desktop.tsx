"use client";

import { useCallback, useState } from "react";

import type { SiteContent } from "@/lib/content";

import ChatPanel from "../playground/ChatPanel";
import { usePlayground } from "../playground/Playground";
import Terminal from "../playground/Terminal";
import type { TerminalData } from "../playground/types";
import AppGrid from "./AppGrid";
import AboutApp from "./apps/AboutApp";
import ExperienceApp from "./apps/ExperienceApp";
import ProjectsApp from "./apps/ProjectsApp";
import ReposApp from "./apps/ReposApp";
import SettingsApp from "./apps/SettingsApp";
import Dock from "./Dock";
import TopBar from "./TopBar";
import Window from "./Window";

type DesktopProps = {
  content: SiteContent;
  terminalData: TerminalData;
};

/**
 * The whole site: a GNOME-style desktop that fills one screen. The top bar,
 * the wallpaper with the open windows, and the dock.
 */
export default function Desktop({ content, terminalData }: DesktopProps) {
  const { windows, focused, chatDraft } = usePlayground();
  const [gridOpen, setGridOpen] = useState(false);
  const closeGrid = useCallback(() => setGridOpen(false), []);
  const [firstName = "", ...rest] = content.home.name.split(" ").filter(Boolean);
  const subline = [rest.join(" ").toLowerCase(), content.home.headline].filter(Boolean).join(" — ");

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <TopBar onActivities={() => setGridOpen((open) => !open)} />

      <div className="wallpaper relative min-h-0 flex-1">
        {/* The name on the wallpaper, behind the windows. */}
        {firstName && (
          <div aria-hidden="true" className="pointer-events-none absolute bottom-24 left-6 select-none sm:bottom-28 sm:left-10">
            <p className="text-[min(12vw,7rem)] leading-[0.9] font-extrabold tracking-[-0.04em] text-white/90">
              {firstName.toLowerCase()}
              <span className="text-accent">.</span>
            </p>
            {subline && <p className="mt-2 font-mono text-xs tracking-wide text-white/60 sm:text-sm">{subline}</p>}
          </div>
        )}

        {/* Windows live above the dock. */}
        <div className="absolute inset-x-0 top-0 bottom-[76px] sm:bottom-[92px]">
          {windows.about.open && <AboutApp content={content} />}
          {windows.projects.open && <ProjectsApp projects={content.projects} />}
          {windows.experience.open && <ExperienceApp work={content.work} education={content.education} />}
          {windows.repos.open && <ReposApp />}
          {windows.terminal.open && (
            <Window app="terminal" title="visitor@romori: ~">
              <Terminal data={terminalData} focused={focused === "terminal"} />
            </Window>
          )}
          {windows.messages.open && (
            <Window app="messages">
              <ChatPanel key={chatDraft} draft={chatDraft} />
            </Window>
          )}
          {windows.settings.open && <SettingsApp content={content} />}
        </div>

        {gridOpen && <AppGrid onClose={closeGrid} />}
        <Dock onShowApps={() => setGridOpen((open) => !open)} />
      </div>
    </div>
  );
}
