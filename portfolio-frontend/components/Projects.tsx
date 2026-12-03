import { PrismicRichText } from "@prismicio/react";
import Image from "next/image";

import type { Project } from "@/lib/content";
import { formatPeriod } from "@/lib/format";

import { ArrowUpRight } from "./Icons";
import Row from "./Row";
import Section from "./Section";

export default function Projects({ projects }: { projects: Project[] }) {
  if (projects.length === 0) return null;

  return (
    <Section id="projects" title="Selected work">
      <div>
        {projects.map((project) => (
          <Row
            key={project.id}
            period={formatPeriod(project.start, project.end)}
            title={project.title}
            summary={project.summary}
          >
            <div className="prose-text max-w-prose text-sm leading-relaxed text-muted">
              <PrismicRichText field={project.description} />
            </div>
            {project.image && (
              <Image
                src={project.image.url}
                alt={project.image.alt}
                width={640}
                height={360}
                className="mt-5 aspect-video w-full max-w-md rounded-lg object-cover ring-1 ring-line"
              />
            )}
            {project.links.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                {project.links.map((link) => (
                  <li key={link.url}>
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-fg hover:text-accent"
                    >
                      {link.label}
                      <ArrowUpRight />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </Row>
        ))}
      </div>
    </Section>
  );
}
