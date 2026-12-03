"use client";

import { track } from "@/lib/analytics";

type TrackedLinkProps = {
  href: string;
  event: { name: "cv_downloaded"; properties: { via: "link" } };
  className?: string;
  children: React.ReactNode;
};

/** An external link that sends an analytics event when clicked. */
export default function TrackedLink({ href, event, className, children }: TrackedLinkProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className={className}
      onClick={() => track(event.name, event.properties)}
    >
      {children}
    </a>
  );
}
