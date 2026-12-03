"use client";

import { useEffect } from "react";

import type { SiteContent } from "@/lib/content";

import { usePlayground } from "../playground/Playground";
import { SECTIONS, type Section } from "../playground/types";
import Clock from "./Clock";
import DotField from "./DotField";
import KineticName from "./KineticName";
import { ContactPanel, ExperiencePanel, NowPanel, WorkPanel } from "./Panels";

/**
 * The whole site on one screen: a dot field, the first name in huge kinetic
 * type, one content panel and the tabs that switch it. Nothing scrolls except
 * the panel itself, when its content is long.
 */
export default function Stage({ content }: { content: SiteContent }) {
  const { section, showSection, openTerminal } = usePlayground();
  const [firstName, ...rest] = content.home.name.split(" ");

  useNumberKeys(showSection);

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden">
      <DotField />

      <header className="flex items-center justify-between px-5 pt-4 font-mono text-[11px] tracking-[0.14em] text-muted uppercase sm:px-8 sm:pt-6">
        <span>romori.dev</span>
        <span className="flex items-center gap-2">
          <span className="inline-block size-1.5 animate-pulse rounded-full bg-accent" aria-hidden="true" />
          <Clock />
        </span>
      </header>

      <main className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5 px-5 sm:gap-7">
        <div className="text-center">
          <KineticName text={firstName} label={content.home.name} />
          <p className="mt-3 font-mono text-[11px] tracking-[0.18em] text-muted uppercase sm:text-xs">
            {rest.join(" ")}
            {content.home.headline && (
              <>
                <span className="mx-2 text-accent">/</span>
                {content.home.headline}
              </>
            )}
          </p>
        </div>

        <div
          id="panel"
          role="tabpanel"
          aria-labelledby={`tab-${section}`}
          className="panel-frame relative h-[clamp(12rem,32dvh,19rem)] w-full max-w-2xl overflow-y-auto border border-line bg-bg/70 p-5 backdrop-blur-sm sm:p-6"
        >
          <div key={section} className="fade-up">
            {section === "now" && <NowPanel content={content} />}
            {section === "work" && <WorkPanel projects={content.projects} />}
            {section === "experience" && <ExperiencePanel work={content.work} education={content.education} />}
            {section === "contact" && <ContactPanel content={content} />}
          </div>
        </div>
      </main>

      <footer className="flex flex-col items-center gap-3 px-5 pb-4 sm:flex-row sm:justify-between sm:px-8 sm:pb-6">
        <nav role="tablist" aria-label="Sections" className="order-1 flex gap-1 font-mono text-[11px] tracking-[0.14em] uppercase sm:order-2 sm:text-xs">
          {SECTIONS.map((name, index) => (
            <button
              key={name}
              id={`tab-${name}`}
              type="button"
              role="tab"
              aria-selected={section === name}
              aria-controls="panel"
              onClick={() => showSection(name)}
              className={`px-2 py-1.5 transition-colors sm:px-3 ${
                section === name ? "bg-fg text-bg" : "text-muted hover:text-fg"
              }`}
            >
              <span className={`mr-1.5 hidden sm:inline ${section === name ? "text-bg/50" : "text-faint"}`}>{index + 1}</span>
              {name}
            </button>
          ))}
        </nav>
        <span className="order-2 hidden font-mono text-[11px] text-faint sm:order-1 sm:inline">
          © {new Date().getFullYear()}
        </span>
        <button
          type="button"
          onClick={() => openTerminal("button")}
          className="order-3 font-mono text-[11px] text-faint transition-colors hover:text-fg"
        >
          <span className="text-accent">&gt;_</span> <span className="hidden sm:inline">press ` for </span>terminal
          <span className="cursor-blink ml-1 text-accent" aria-hidden="true">
            ▌
          </span>
        </button>
      </footer>
    </div>
  );
}

/** Keys 1–4 switch sections, unless the visitor is typing somewhere. */
function useNumberKeys(showSection: (section: Section) => void) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const index = Number(event.key) - 1;
      if (SECTIONS[index]) showSection(SECTIONS[index]);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showSection]);
}
