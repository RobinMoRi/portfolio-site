import { PrismicRichText } from "@prismicio/react";
import Image from "next/image";

import type { HomeContent } from "@/lib/content";

import { ArrowDown, ArrowUpRight } from "./Icons";
import TrackedLink from "./TrackedLink";

export default function Hero({ home }: { home: HomeContent }) {
  return (
    <header className="fade-up pt-20 sm:pt-28">
      <div className="flex items-center gap-4">
        <Image
          src={home.avatar.url}
          alt={home.avatar.alt}
          width={56}
          height={56}
          priority
          className="size-14 rounded-full bg-surface object-cover ring-1 ring-line"
        />
        <div>
          <h1 className="text-xl font-medium tracking-tight">{home.name}</h1>
          <p className="text-sm text-muted">{home.location}</p>
        </div>
      </div>

      <p className="mt-10 text-2xl leading-snug font-medium tracking-tight text-balance sm:text-3xl">
        {home.headline}
      </p>

      <div className="prose-text mt-6 max-w-prose leading-relaxed text-muted">
        <PrismicRichText field={home.intro} />
      </div>

      <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        {home.links.map((link) => (
          <li key={link.url}>
            <a
              href={link.url}
              target="_blank"
              rel="noreferrer"
              className="group inline-flex items-center gap-1 text-fg transition-colors hover:text-accent"
            >
              {link.label}
              <ArrowUpRight className="size-3.5 text-faint transition-colors group-hover:text-accent" />
            </a>
          </li>
        ))}
        <li>
          <a
            href={`mailto:${home.email}`}
            className="group inline-flex items-center gap-1 text-fg transition-colors hover:text-accent"
          >
            Email
            <ArrowUpRight className="size-3.5 text-faint transition-colors group-hover:text-accent" />
          </a>
        </li>
        <li>
          <TrackedLink
            href={home.cvUrl}
            event={{ name: "cv_downloaded", properties: { via: "link" } }}
            className="group inline-flex items-center gap-1 text-fg transition-colors hover:text-accent"
          >
            CV
            <ArrowDown className="size-3.5 text-faint transition-colors group-hover:text-accent" />
          </TrackedLink>
        </li>
      </ul>
    </header>
  );
}
