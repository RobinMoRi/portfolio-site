"use client";

import { SliceZone } from "@prismicio/react";
import { useState } from "react";

import type { SiteContent } from "@/lib/content";
import { yearsSince } from "@/lib/format";
import { components } from "@/slices";

import { usePlayground } from "../../playground/Playground";
import { ACCENT_NAMES, ACCENTS } from "../../playground/types";
import { BoxedList, BoxedRow } from "../Boxed";
import Window from "../Window";

type Page = "appearance" | "about";

/** Settings with two pages: the accent colour, and "About" for the site itself. */
export default function SettingsApp({ content }: { content: SiteContent }) {
  const [page, setPage] = useState<Page>("appearance");

  return (
    <Window app="settings">
      {/* On phones the pages sit as tabs along the top; on wider screens, in a sidebar. */}
      <div className="flex h-full flex-col sm:flex-row">
        <nav
          aria-label="Settings"
          className="flex shrink-0 flex-row gap-1 bg-headerbar/60 p-2 text-sm sm:w-48 sm:flex-col sm:gap-0.5"
        >
          {(["appearance", "about"] as const).map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => setPage(name)}
              aria-current={page === name || undefined}
              className={`rounded-md px-2.5 py-1.5 text-left capitalize transition-colors ${
                page === name ? "bg-white/10 font-bold" : "hover:bg-white/5"
              }`}
            >
              {name}
            </button>
          ))}
        </nav>
        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto bg-bg px-5 py-5 sm:px-6">
          {page === "appearance" ? <Appearance /> : <About content={content} />}
        </div>
      </div>
    </Window>
  );
}

function Appearance() {
  const { accent, setAccent } = usePlayground();
  const [lightTried, setLightTried] = useState(false);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h3 className="mb-2 text-[13px] font-bold">Style</h3>
        <div className="flex flex-wrap gap-4">
          <StyleCard label="Default" light onClick={() => setLightTried(true)} />
          <StyleCard label="Dark" selected />
        </div>
        {lightTried && (
          <p role="status" className="mt-2 text-xs text-muted">
            Light style isn&apos;t installed. Real developers work in the dark.
          </p>
        )}
      </div>

      <div>
        <h3 className="mb-2 text-[13px] font-bold">Accent Color</h3>
        <div className="flex flex-wrap gap-2.5 rounded-xl bg-card p-3.5" role="radiogroup" aria-label="Accent color">
          {ACCENT_NAMES.map((name) => (
            <button
              key={name}
              type="button"
              role="radio"
              aria-checked={accent === name}
              aria-label={name}
              title={name}
              onClick={() => setAccent(name)}
              className={`grid size-8 place-items-center rounded-full ring-offset-2 ring-offset-card transition-shadow ${
                accent === name ? "ring-2 ring-white" : "hover:ring-2 hover:ring-white/40"
              }`}
              style={{ background: ACCENTS[name] }}
            >
              {accent === name && (
                <svg viewBox="0 0 16 16" className="size-4 text-white" aria-hidden="true">
                  <path d="M3.5 8.5l3 3 6-7" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function StyleCard({ label, light, selected, onClick }: { label: string; light?: boolean; selected?: boolean; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={selected} className="flex flex-col items-center gap-1.5 text-xs">
      <span
        className={`block h-20 w-32 overflow-hidden rounded-lg p-2 ${light ? "bg-[#fafafa]" : "bg-[#1e1e1e]"} ${
          selected ? "ring-2 ring-accent ring-offset-2 ring-offset-bg" : "ring-1 ring-white/10"
        }`}
        aria-hidden="true"
      >
        <span className={`block h-full rounded ${light ? "bg-white shadow" : "bg-[#303030]"}`}>
          <span className={`block h-3 rounded-t ${light ? "bg-[#ebebeb]" : "bg-[#3a3a3a]"}`} />
        </span>
      </span>
      {label}
    </button>
  );
}

function About({ content }: { content: SiteContent }) {
  const starts = content.work.map((job) => job.start).filter((start): start is string => Boolean(start));
  const years = yearsSince(starts.sort()[0] ?? null);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col items-center py-2 text-center">
        <span className="text-4xl font-bold tracking-tight">
          romori<span className="text-accent">.dev</span>
        </span>
        <span className="mt-1 text-xs text-muted">A portfolio pretending to be a desktop</span>
      </div>

      <BoxedList>
        <BoxedRow title="Device Name" suffix="romori" />
        {content.home.name && <BoxedRow title="Owner" suffix={content.home.name} />}
        {years !== null && <BoxedRow title="Uptime" suffix={`${years} years in tech`} />}
        <BoxedRow title="Windowing System" suffix="Your browser" />
      </BoxedList>

      {content.colophon.length > 0 && (
        <div className="prose-text text-sm leading-relaxed text-muted">
          <SliceZone slices={content.colophon} components={components} />
        </div>
      )}
    </div>
  );
}
