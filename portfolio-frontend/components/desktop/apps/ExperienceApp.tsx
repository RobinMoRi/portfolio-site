"use client";

import { PrismicRichText } from "@prismicio/react";
import { useState } from "react";

import type { Experience } from "@/lib/content";
import { formatPeriod } from "@/lib/format";

import Window, { BackIcon, HeaderButton } from "../Window";
import MiniMap from "./MiniMap";

type ExperienceAppProps = { work: Experience[]; education: Experience[] };

/**
 * A split view like GNOME Settings: jobs and degrees in the sidebar, the
 * selected one on the right. On phones the list and the details take turns.
 */
export default function ExperienceApp({ work, education }: ExperienceAppProps) {
  const all = [...work, ...education];
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showDetail, setShowDetail] = useState(false);
  const selected = all.find((item) => item.id === selectedId) ?? all[0];

  function select(id: string) {
    setSelectedId(id);
    setShowDetail(true);
  }

  return (
    <Window
      app="experience"
      headerStart={
        showDetail && (
          <span className="sm:hidden">
            <HeaderButton onClick={() => setShowDetail(false)} label="Back">
              <BackIcon />
            </HeaderButton>
          </span>
        )
      }
    >
      <div className="flex h-full">
        <nav
          aria-label="Résumé"
          className={`w-full shrink-0 overflow-y-auto bg-headerbar/60 p-2 sm:block sm:w-64 ${showDetail ? "hidden" : "block"}`}
        >
          <Group label="Work" items={work} selectedId={selected?.id} onSelect={select} />
          <Group label="Education" items={education} selectedId={selected?.id} onSelect={select} />
        </nav>

        {selected && (
          <article className={`min-w-0 flex-1 overflow-y-auto bg-bg px-6 py-5 sm:block ${showDetail ? "block" : "hidden"}`}>
            <p className="text-xs text-muted">{formatPeriod(selected.start, selected.end)}</p>
            <h1 className="mt-1 text-xl font-bold">{selected.title}</h1>
            <p className="text-sm text-muted">{selected.org}</p>
            {selected.location && <MiniMap key={selected.id} {...selected.location} org={selected.org} />}
            <div className="prose-text mt-4 text-[15px] leading-relaxed">
              <PrismicRichText field={selected.description} />
            </div>
            {selected.skills.length > 0 && (
              <ul className="mt-5 flex flex-wrap gap-1.5" aria-label="Skills">
                {selected.skills.map((skill) => (
                  <li key={skill} className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-bold">
                    {skill}
                  </li>
                ))}
              </ul>
            )}
          </article>
        )}
      </div>
    </Window>
  );
}

function Group({
  label,
  items,
  selectedId,
  onSelect,
}: {
  label: string;
  items: Experience[];
  selectedId: string | undefined;
  onSelect: (id: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <div className="mb-3">
      <h2 className="px-2.5 pt-1 pb-1.5 text-xs font-bold text-muted">{label}</h2>
      <ul className="flex flex-col gap-0.5">
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => onSelect(item.id)}
              aria-current={item.id === selectedId || undefined}
              className={`w-full rounded-md px-2.5 py-1.5 text-left transition-colors ${
                item.id === selectedId ? "bg-white/10" : "hover:bg-white/5"
              }`}
            >
              <span className="flex items-center gap-1.5 truncate text-sm">
                {item.active && <span className="size-2 shrink-0 rounded-full bg-accent" aria-label="Current" />}
                {item.org}
              </span>
              <span className="block truncate text-xs text-muted">
                {item.title} · {formatPeriod(item.start, item.end)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
