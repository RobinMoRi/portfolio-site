"use client";

import { PrismicNextImage } from "@prismicio/next";
import { PrismicRichText } from "@prismicio/react";
import { useState } from "react";

import { track } from "@/lib/analytics";
import type { Experience, Project, SiteContent } from "@/lib/content";
import { formatPeriod } from "@/lib/format";

import { ArrowDown, ArrowUpRight } from "../Icons";
import { usePlayground } from "../playground/Playground";

// The four panels the tabs switch between. Each fits in the fixed-height
// panel box; a list opens one item in place, with a back button.

export function NowPanel({ content }: { content: SiteContent }) {
  const current = content.work.find((job) => job.active);

  return (
    <div className="flex flex-col gap-4">
      {current && (
        <div>
          <Label>Currently</Label>
          <p className="mt-2 text-xl leading-snug font-medium sm:text-2xl">
            {current.title} <span className="text-muted">at</span> {current.org}
          </p>
          {current.summary && <p className="mt-2 leading-relaxed text-muted">{current.summary}</p>}
        </div>
      )}
      {content.home.intro.length > 0 && (
        <div className="prose-text leading-relaxed text-muted">
          <PrismicRichText field={content.home.intro} />
        </div>
      )}
    </div>
  );
}

export function WorkPanel({ projects }: { projects: Project[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = projects.find((project) => project.id === openId);

  if (open) {
    return (
      <Detail onBack={() => setOpenId(null)} period={formatPeriod(open.start, open.end)} title={open.title}>
        <div className="flex flex-col gap-4 sm:flex-row">
          {open.image && (
            <PrismicNextImage
              field={open.image}
              width={220}
              height={140}
              imgixParams={{ fit: "crop", w: 440, h: 280 }}
              className="h-[140px] w-[220px] shrink-0 object-cover ring-1 ring-line"
              fallbackAlt=""
            />
          )}
          <div className="prose-text text-sm leading-relaxed text-muted">
            <PrismicRichText field={open.description} />
            <Links links={open.links} />
          </div>
        </div>
      </Detail>
    );
  }

  return <List items={projects.map((p) => ({ id: p.id, period: formatPeriod(p.start, p.end), title: p.title }))} onOpen={setOpenId} />;
}

export function ExperiencePanel({ work, education }: { work: Experience[]; education: Experience[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = [...work, ...education].find((item) => item.id === openId);

  if (open) {
    return (
      <Detail
        onBack={() => setOpenId(null)}
        period={formatPeriod(open.start, open.end)}
        title={`${open.title} · ${open.org}`}
      >
        <div className="prose-text text-sm leading-relaxed text-muted">
          <PrismicRichText field={open.description} />
        </div>
        {open.skills.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Skills">
            {open.skills.map((skill) => (
              <li key={skill} className="border border-line px-2 py-0.5 font-mono text-[11px] text-muted">
                {skill}
              </li>
            ))}
          </ul>
        )}
      </Detail>
    );
  }

  const toItem = (item: Experience) => ({
    id: item.id,
    period: formatPeriod(item.start, item.end),
    title: item.title,
    org: item.org,
    active: item.active,
  });

  return (
    <div className="flex flex-col gap-4">
      <List items={work.map(toItem)} onOpen={setOpenId} />
      {education.length > 0 && (
        <div>
          <Label>Education</Label>
          <div className="mt-1">
            <List items={education.map(toItem)} onOpen={setOpenId} />
          </div>
        </div>
      )}
    </div>
  );
}

export function ContactPanel({ content }: { content: SiteContent }) {
  const { openChat } = usePlayground();
  const [copied, setCopied] = useState(false);
  const { email, links, cvUrl } = content.home;

  return (
    <div className="flex flex-col gap-5">
      <div>
        <Label>Say hi</Label>
        <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <a href={`mailto:${email}`} className="text-xl font-medium hover:text-accent sm:text-2xl">
            {email}
          </a>
          <button
            type="button"
            className="font-mono text-xs text-faint hover:text-accent"
            onClick={() => void navigator.clipboard.writeText(email).then(() => setCopied(true))}
          >
            {copied ? "copied" : "copy"}
          </button>
        </div>
        <button
          type="button"
          onClick={() => openChat("button")}
          className="mt-3 inline-flex items-center gap-2 bg-accent px-3 py-1.5 font-mono text-xs font-medium text-bg uppercase transition-opacity hover:opacity-85"
        >
          Message me here
          <ArrowUpRight />
        </button>
      </div>
      <ul className="flex flex-wrap gap-x-6 gap-y-2 font-mono text-xs uppercase">
        {links.map((link) => (
          <li key={link.url}>
            <a href={link.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-accent">
              {link.label}
              <ArrowUpRight className="size-3 text-faint" />
            </a>
          </li>
        ))}
        <li>
          <a
            href={cvUrl}
            target="_blank"
            rel="noreferrer"
            onClick={() => track("cv_downloaded", { via: "link" })}
            className="inline-flex items-center gap-1 hover:text-accent"
          >
            CV
            <ArrowDown className="size-3 text-faint" />
          </a>
        </li>
      </ul>
    </div>
  );
}

// ── Shared pieces ──────────────────────────────────────────────────────

function Label({ children }: { children: React.ReactNode }) {
  return <p className="font-mono text-[11px] tracking-[0.18em] text-faint uppercase">{children}</p>;
}

type ListItem = { id: string; period: string; title: string; org?: string; active?: boolean };

function List({ items, onOpen }: { items: ListItem[]; onOpen: (id: string) => void }) {
  return (
    <ul>
      {items.map((item) => (
        <li key={item.id}>
          <button
            type="button"
            onClick={() => onOpen(item.id)}
            className="group grid w-full grid-cols-[6.5rem_1fr_auto] items-baseline gap-3 border-b border-line py-2 text-left"
          >
            <span className="font-mono text-xs text-faint tabular-nums">
              {item.active && <span className="mr-1.5 inline-block size-1.5 animate-pulse bg-accent align-middle" />}
              {item.period}
            </span>
            <span className="truncate transition-colors group-hover:text-accent">
              {item.title}
              {item.org && <span className="text-muted"> · {item.org}</span>}
            </span>
            <span className="font-mono text-xs text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-accent">
              →
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function Detail({
  onBack,
  period,
  title,
  children,
}: {
  onBack: () => void;
  period: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="fade-up">
      <button type="button" onClick={onBack} className="font-mono text-xs text-faint hover:text-accent">
        ← back
      </button>
      <p className="mt-2 font-mono text-xs text-faint">{period}</p>
      <h2 className="mb-3 text-lg font-medium">{title}</h2>
      {children}
    </div>
  );
}

function Links({ links }: { links: { label: string; url: string }[] }) {
  if (links.length === 0) return null;
  return (
    <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs">
      {links.map((link) => (
        <li key={link.url}>
          <a href={link.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-fg hover:text-accent">
            {link.label}
            <ArrowUpRight className="size-3" />
          </a>
        </li>
      ))}
    </ul>
  );
}
