import { PrismicRichText } from "@prismicio/react";

import type { Experience } from "@/lib/content";
import { formatPeriod } from "@/lib/format";

import Row from "./Row";
import Section from "./Section";

type ExperienceListProps = {
  work: Experience[];
  education: Experience[];
};

export default function ExperienceList({ work, education }: ExperienceListProps) {
  return (
    <>
      {work.length > 0 && (
        <Section id="experience" title="Experience">
          <Items items={work} />
        </Section>
      )}
      {education.length > 0 && (
        <Section id="education" title="Education">
          <Items items={education} />
        </Section>
      )}
    </>
  );
}

function Items({ items }: { items: Experience[] }) {
  return (
    <div>
      {items.map((item) => (
        <Row
          key={item.id}
          period={formatPeriod(item.start, item.end)}
          title={item.title}
          subtitle={item.org}
          highlight={item.active}
        >
          <div className="prose-text max-w-prose text-sm leading-relaxed text-muted">
            <PrismicRichText field={item.description} />
          </div>
          {item.skills.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Skills">
              {item.skills.map((skill) => (
                <li
                  key={skill}
                  className="rounded-full border border-line px-2.5 py-0.5 font-mono text-[11px] text-muted"
                >
                  {skill}
                </li>
              ))}
            </ul>
          )}
        </Row>
      ))}
    </div>
  );
}
