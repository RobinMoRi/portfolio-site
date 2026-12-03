"use client";

import { PrismicNextImage } from "@prismicio/next";
import { SliceZone } from "@prismicio/react";
import { useState } from "react";

import { track } from "@/lib/analytics";
import type { SiteContent } from "@/lib/content";
import { components } from "@/slices";

import { usePlayground } from "../../playground/Playground";
import { BoxedList, BoxedRow, Chevron, ExternalArrow } from "../Boxed";
import { ChatIcon, DownloadIcon, LinkIcon, MailIcon } from "../SymbolicIcons";
import Window from "../Window";

/** Who Robin is: the AboutMe page from Prismic, the current job and contact details. */
export default function AboutApp({ content }: { content: SiteContent }) {
  const { openApp, openChat } = usePlayground();
  const [copied, setCopied] = useState(false);
  const { home, about, work } = content;
  const current = work.find((job) => job.active);

  return (
    <Window app="about">
      <div className="h-full overflow-y-auto px-6 py-6">
        <div className="mx-auto flex max-w-lg flex-col gap-6">
          <div className="flex flex-col items-center text-center">
            {home.avatar ? (
              <PrismicNextImage
                field={home.avatar}
                width={96}
                height={96}
                imgixParams={{ fit: "crop", w: 192, h: 192 }}
                className="size-24 rounded-full object-cover"
                fallbackAlt=""
              />
            ) : (
              home.name && (
                <span className="grid size-24 place-items-center rounded-full bg-accent text-3xl font-bold text-white">
                  {initials(home.name)}
                </span>
              )
            )}
            {home.name && <h1 className="mt-4 text-2xl font-bold">{home.name}</h1>}
            {home.headline && <p className="mt-1 text-sm text-muted">{home.headline}</p>}
          </div>

          {about.length > 0 && (
            <div className="prose-text text-[15px] leading-relaxed">
              <SliceZone slices={about} components={components} />
            </div>
          )}

          {current && (
            <BoxedList label="Now">
              <BoxedRow
                title={`${current.title} at ${current.org}`}
                subtitle={current.summary}
                suffix={<Chevron />}
                onClick={() => openApp("experience")}
              />
            </BoxedList>
          )}

          <BoxedList label="Contact">
            {home.email && (
              <BoxedRow
                prefix={<MailIcon />}
                title="Email"
                subtitle={home.email}
                suffix={
                  <button
                    type="button"
                    className="rounded-md px-2 py-1 text-xs font-bold text-fg hover:bg-white/10"
                    onClick={() => void navigator.clipboard.writeText(home.email).then(() => setCopied(true))}
                  >
                    {copied ? "Copied" : "Copy"}
                  </button>
                }
              />
            )}
            <BoxedRow
              prefix={<ChatIcon />}
              title="Send a message"
              subtitle="Goes straight to Robin on Discord"
              suffix={<Chevron />}
              onClick={() => openChat("button")}
            />
            {home.links.map((link) => (
              <BoxedRow
                key={link.url}
                prefix={<LinkIcon url={link.url} />}
                title={link.label}
                subtitle={link.url.replace(/^https?:\/\/(www\.)?/, "")}
                suffix={<ExternalArrow />}
                href={link.url}
              />
            ))}
            {home.cvUrl && (
              <li>
                <a
                  href={home.cvUrl}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => track("cv_downloaded", { via: "link" })}
                  className="flex min-h-[50px] items-center gap-3 px-3.5 py-2 text-sm transition-colors hover:bg-white/5"
                >
                  <DownloadIcon className="text-fg/80" />
                  <span className="flex-1">Download CV</span>
                  <ExternalArrow />
                </a>
              </li>
            )}
          </BoxedList>

          <p className="pb-2 text-center text-xs text-faint">
            Tip: press <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono">`</kbd> for a terminal.
          </p>
        </div>
      </div>
    </Window>
  );
}

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("");
}
