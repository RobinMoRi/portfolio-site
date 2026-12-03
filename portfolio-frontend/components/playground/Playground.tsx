"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

import { track } from "@/lib/analytics";

import ChatPanel from "./ChatPanel";
import { Crash, Drone, Platoon } from "./Eggs";
import Terminal from "./Terminal";
import type { Accent, PlaygroundActions, Section, TerminalData } from "./types";

const PlaygroundContext = createContext<PlaygroundActions | null>(null);

export function usePlayground(): PlaygroundActions {
  const actions = useContext(PlaygroundContext);
  if (!actions) throw new Error("usePlayground must be used inside <Playground>");
  return actions;
}

// Keys that open the terminal: ` on US keyboards, § where Nordic keyboards
// have it, and ~ for good measure. The Quake console used the same key.
const TERMINAL_KEYS = new Set(["`", "§", "~"]);

const KONAMI = [
  "ArrowUp",
  "ArrowUp",
  "ArrowDown",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "ArrowLeft",
  "ArrowRight",
  "b",
  "a",
];

type PlaygroundProps = {
  data: TerminalData;
  children: React.ReactNode;
};

/**
 * Holds everything interactive on the page: the visible section, the
 * terminal, the chat and the easter eggs.
 */
export default function Playground({ data, children }: PlaygroundProps) {
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [chat, setChat] = useState<{ open: boolean; draft: string }>({ open: false, draft: "" });
  const [flights, setFlights] = useState<number[]>([]);
  const [cruise, setCruise] = useState(false);
  const [crashing, setCrashing] = useState(false);
  const [accent, setAccentState] = useState<Accent>("ember");
  const [section, setSection] = useState<Section>("now");
  const cruiseRef = useRef(false);

  const openTerminal = useCallback((via: "keyboard" | "button") => {
    setTerminalOpen(true);
    track("terminal_opened", { via });
  }, []);

  const closeTerminal = useCallback(() => setTerminalOpen(false), []);

  const openChat = useCallback((via: "button" | "terminal", draft = "") => {
    setTerminalOpen(false);
    setChat({ open: true, draft });
    track("chat_opened", { via });
  }, []);

  const launchDrone = useCallback(() => {
    setFlights((current) => [...current, Date.now()]);
    track("easter_egg_found", { egg: "drone" });
  }, []);

  const toggleCruise = useCallback(() => {
    cruiseRef.current = !cruiseRef.current;
    setCruise(cruiseRef.current);
    if (cruiseRef.current) track("easter_egg_found", { egg: "cruise" });
    return cruiseRef.current;
  }, []);

  const crash = useCallback(() => {
    setTerminalOpen(false);
    setCrashing(true);
    track("easter_egg_found", { egg: "rm-rf" });
  }, []);

  const setAccent = useCallback((next: Accent) => {
    setAccentState(next);
    if (next === "ember") delete document.documentElement.dataset.accent;
    else document.documentElement.dataset.accent = next;
    track("easter_egg_found", { egg: `theme-${next}` });
  }, []);

  const actions = useMemo<PlaygroundActions>(
    () => ({
      openTerminal,
      closeTerminal,
      openChat,
      launchDrone,
      toggleCruise,
      crash,
      setAccent,
      accent,
      section,
      showSection: setSection,
    }),
    [openTerminal, closeTerminal, openChat, launchDrone, toggleCruise, crash, setAccent, accent, section],
  );

  useTerminalShortcut(terminalOpen || chat.open, openTerminal);
  useKonamiCode(launchDrone);
  useConsoleGreeting();

  return (
    <PlaygroundContext.Provider value={actions}>
      {children}
      <Terminal open={terminalOpen} data={data} />
      <ChatPanel
        open={chat.open}
        draft={chat.draft}
        onClose={() => setChat({ open: false, draft: "" })}
      />
      {flights.map((id) => (
        <Drone key={id} onDone={() => setFlights((current) => current.filter((f) => f !== id))} />
      ))}
      {cruise && <Platoon />}
      {crashing && <Crash onDone={() => setCrashing(false)} />}
    </PlaygroundContext.Provider>
  );
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}

function useTerminalShortcut(busy: boolean, openTerminal: (via: "keyboard") => void) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (busy || event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTyping(event.target)) return;
      if (!TERMINAL_KEYS.has(event.key)) return;
      event.preventDefault();
      openTerminal("keyboard");
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [busy, openTerminal]);
}

function useKonamiCode(onMatch: () => void) {
  useEffect(() => {
    let position = 0;
    function onKeyDown(event: KeyboardEvent) {
      if (isTyping(event.target)) return;
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      if (key === KONAMI[position]) {
        position += 1;
        if (position === KONAMI.length) {
          position = 0;
          onMatch();
        }
      } else {
        position = key === KONAMI[0] ? 1 : 0;
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onMatch]);
}

function useConsoleGreeting() {
  useEffect(() => {
    console.log(
      "%c romori.dev %c\n\nHello, fellow developer 👋\nSince you're in here: press ` (or §) on the page to open a terminal.\nTry `sudo hire robin`.",
      "background:#ff7a45;color:#0c0c0d;font-weight:600;padding:2px 6px;border-radius:3px",
      "color:inherit",
    );
  }, []);
}
