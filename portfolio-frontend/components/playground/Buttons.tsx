"use client";

import { usePlayground } from "./Playground";

/** Opens the chat panel. */
export function ChatButton({ className, children }: { className?: string; children: React.ReactNode }) {
  const { openChat } = usePlayground();
  return (
    <button type="button" onClick={() => openChat("button")} className={className}>
      {children}
    </button>
  );
}

/** Opens the terminal. The main way in on phones, where there's no ` key. */
export function TerminalButton({ className, children }: { className?: string; children: React.ReactNode }) {
  const { openTerminal } = usePlayground();
  return (
    <button type="button" onClick={() => openTerminal("button")} className={className}>
      {children}
    </button>
  );
}
