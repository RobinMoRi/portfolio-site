import type { HomeContent } from "@/lib/content";

import { ChatButton, TerminalButton } from "./playground/Buttons";
import Section from "./Section";

export default function Footer({ home }: { home: HomeContent }) {
  return (
    <footer>
      <Section id="contact" title="Contact">
        <p className="max-w-prose text-lg leading-relaxed">
          Want to build something, or just say hi?{" "}
          <a
            href={`mailto:${home.email}`}
            className="underline decoration-faint underline-offset-4 transition-colors hover:decoration-accent"
          >
            Send an email
          </a>{" "}
          or{" "}
          <ChatButton className="cursor-pointer underline decoration-faint underline-offset-4 transition-colors hover:decoration-accent">
            message me here
          </ChatButton>
          .
        </p>
      </Section>

      <div className="mt-24 mb-10 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6 font-mono text-xs text-faint">
        <span>© {new Date().getFullYear()} {home.name}</span>
        <TerminalButton className="group inline-flex cursor-pointer items-center gap-2 transition-colors hover:text-muted">
          <span className="text-accent">&gt;_</span>
          <span>
            <span className="hidden sm:inline">press ` or open the </span>
            <span className="sm:hidden">open the </span>terminal
          </span>
          <span className="cursor-blink text-accent" aria-hidden="true">
            ▌
          </span>
        </TerminalButton>
      </div>
    </footer>
  );
}
