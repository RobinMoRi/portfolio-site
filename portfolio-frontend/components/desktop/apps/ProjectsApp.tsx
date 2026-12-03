"use client";

import { PrismicNextImage } from "@prismicio/next";
import { PrismicRichText } from "@prismicio/react";
import { useState } from "react";

import type { Project } from "@/lib/content";
import { formatPeriod } from "@/lib/format";

import { ProjectsIcon } from "../AppIcons";
import { ExternalArrow } from "../Boxed";
import Window, { BackIcon, HeaderButton } from "../Window";

/** A file manager: one folder per project; opening a folder shows the project. */
export default function ProjectsApp({ projects }: { projects: Project[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = projects.find((project) => project.id === openId);

  return (
    <Window
      app="projects"
      title={open ? open.title : "Projects"}
      headerStart={
        open && (
          <HeaderButton onClick={() => setOpenId(null)} label="Back">
            <BackIcon />
          </HeaderButton>
        )
      }
    >
      {open ? (
        <div className="h-full overflow-y-auto px-6 py-5">
          <p className="text-xs text-muted">
            ~/projects/{open.id} · {formatPeriod(open.start, open.end)}
          </p>
          <h1 className="mt-1 mb-4 text-xl font-bold">{open.title}</h1>
          {open.image && (
            <PrismicNextImage
              field={open.image}
              width={560}
              height={300}
              imgixParams={{ fit: "crop", w: 1120, h: 600 }}
              className="mb-4 aspect-[56/30] w-full rounded-xl object-cover"
              fallbackAlt=""
            />
          )}
          <div className="prose-text text-[15px] leading-relaxed">
            <PrismicRichText field={open.description} />
          </div>
          {open.links.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {open.links.map((link) => (
                <a
                  key={link.url}
                  href={link.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-md bg-white/10 px-3 py-1.5 text-sm font-bold hover:bg-white/15"
                >
                  {link.label}
                  <ExternalArrow />
                </a>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="flex h-full">
          <nav aria-label="Places" className="hidden w-44 shrink-0 flex-col gap-0.5 bg-headerbar/60 p-2 text-sm sm:flex">
            <span className="flex items-center gap-2 rounded-md bg-white/10 px-2.5 py-1.5 font-bold">
              <FolderGlyph /> Projects
            </span>
            <span className="flex items-center gap-2 px-2.5 py-1.5 text-muted">
              <FolderGlyph /> Secrets
              <span className="sr-only">(try the terminal)</span>
            </span>
          </nav>
          <ul className="grid flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(130px,1fr))] content-start gap-2 overflow-y-auto bg-bg p-4">
            {projects.map((project) => (
              <li key={project.id}>
                <button
                  type="button"
                  onClick={() => setOpenId(project.id)}
                  className="flex w-full flex-col items-center gap-1.5 rounded-xl p-3 text-center transition-colors hover:bg-white/5 focus:bg-accent/25"
                >
                  <ProjectsIcon className="size-16" />
                  <span className="line-clamp-2 text-sm leading-tight">{project.title}</span>
                  <span className="text-xs text-muted">{formatPeriod(project.start, project.end)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Window>
  );
}

function FolderGlyph() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true" fill="currentColor">
      <path d="M2 4a1 1 0 0 1 1-1h3.5l1.5 1.5H13a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1z" />
    </svg>
  );
}
