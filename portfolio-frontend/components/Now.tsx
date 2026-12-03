import type { Experience } from "@/lib/content";

import Section from "./Section";

/**
 * What Robin does right now. It comes from the ongoing job in Prismic, so it
 * updates itself when a new job is added there.
 */
export default function Now({ current }: { current: Experience | undefined }) {
  if (!current) return null;

  return (
    <Section id="now" title="Now">
      <p className="text-lg leading-relaxed">
        <span className="text-fg">{current.title}</span>{" "}
        <span className="text-muted">at</span> <span className="text-fg">{current.org}</span>
      </p>
      {current.summary && (
        <p className="mt-2 max-w-prose leading-relaxed text-muted">{current.summary}</p>
      )}
    </Section>
  );
}
