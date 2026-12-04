"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

import { track } from "@/lib/analytics";

import { Crash, Platoon } from "./Eggs";
import DroneGame from "./game/DroneGame";
import { ACCENTS, APPS, type Accent, type AppId, type PlaygroundActions, type Windows } from "./types";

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

/** The About window is open when the page loads; everything else starts closed. */
function initialWindows(): Windows {
  const windows = {} as Windows;
  for (const app of APPS) {
    windows[app] = { open: app === "about", z: app === "about" ? 1 : 0, position: null, size: null, maximized: false };
  }
  return windows;
}

/**
 * Holds everything interactive on the page: the open windows, the terminal,
 * the chat and the easter eggs. The desktop itself is rendered as children.
 */
export default function Playground({ children }: { children: React.ReactNode }) {
  const [windows, setWindows] = useState<Windows>(initialWindows);
  const [chatDraft, setChatDraft] = useState("");
  // The windows as they were before the drone game, put back when it ends.
  const [gameWindows, setGameWindows] = useState<Windows | null>(null);
  const [cruise, setCruise] = useState(false);
  const [crashing, setCrashing] = useState(false);
  const [accent, setAccentState] = useState<Accent>("arch");
  const cruiseRef = useRef(false);

  const focused = useMemo(() => {
    const open = APPS.filter((app) => windows[app].open);
    if (open.length === 0) return null;
    return open.reduce((top, app) => (windows[app].z > windows[top].z ? app : top));
  }, [windows]);

  const focusApp = useCallback((app: AppId) => {
    setWindows((current) => {
      const top = Math.max(...APPS.map((id) => current[id].z));
      if (current[app].z === top && current[app].open) return current;
      return { ...current, [app]: { ...current[app], open: true, z: top + 1 } };
    });
  }, []);

  const openApp = useCallback((app: AppId) => focusApp(app), [focusApp]);

  const closeApp = useCallback((app: AppId) => {
    setWindows((current) => ({ ...current, [app]: { ...current[app], open: false, maximized: false } }));
  }, []);

  const moveWindow = useCallback((app: AppId, position: { x: number; y: number }) => {
    setWindows((current) => ({ ...current, [app]: { ...current[app], position } }));
  }, []);

  const resizeWindow = useCallback(
    (app: AppId, position: { x: number; y: number }, size: { width: number; height: number }) => {
      setWindows((current) => ({ ...current, [app]: { ...current[app], position, size } }));
    },
    [],
  );

  const toggleMaximize = useCallback((app: AppId) => {
    setWindows((current) => ({ ...current, [app]: { ...current[app], maximized: !current[app].maximized } }));
  }, []);

  const openTerminal = useCallback(
    (via: "keyboard" | "button") => {
      openApp("terminal");
      track("terminal_opened", { via });
    },
    [openApp],
  );

  const closeTerminal = useCallback(() => closeApp("terminal"), [closeApp]);

  const openChat = useCallback(
    (via: "button" | "terminal", draft = "") => {
      setChatDraft(draft);
      openApp("messages");
      track("chat_opened", { via });
    },
    [openApp],
  );

  /** Starts UAV Courier, the drone game. Windows are put away while it runs. */
  const launchDrone = useCallback(() => {
    if (gameWindows) return;
    setGameWindows(windows);
    setWindows((current) => {
      const closed = { ...current };
      for (const app of APPS) closed[app] = { ...current[app], open: false };
      return closed;
    });
    track("easter_egg_found", { egg: "drone" });
  }, [gameWindows, windows]);

  const endGame = useCallback(() => {
    if (gameWindows) setWindows(gameWindows);
    setGameWindows(null);
  }, [gameWindows]);

  const toggleCruise = useCallback(() => {
    cruiseRef.current = !cruiseRef.current;
    setCruise(cruiseRef.current);
    if (cruiseRef.current) track("easter_egg_found", { egg: "cruise" });
    return cruiseRef.current;
  }, []);

  const crash = useCallback(() => {
    setCrashing(true);
    track("easter_egg_found", { egg: "shutdown" });
  }, []);

  const setAccent = useCallback((next: Accent) => {
    setAccentState(next);
    document.documentElement.style.setProperty("--accent", ACCENTS[next]);
    track("easter_egg_found", { egg: `theme-${next}` });
  }, []);

  const actions = useMemo<PlaygroundActions>(
    () => ({
      windows,
      focused,
      openApp,
      closeApp,
      focusApp,
      moveWindow,
      resizeWindow,
      toggleMaximize,
      openTerminal,
      closeTerminal,
      openChat,
      chatDraft,
      launchDrone,
      toggleCruise,
      cruise,
      crash,
      setAccent,
      accent,
    }),
    [
      windows,
      focused,
      openApp,
      closeApp,
      focusApp,
      moveWindow,
      resizeWindow,
      toggleMaximize,
      openTerminal,
      closeTerminal,
      openChat,
      chatDraft,
      launchDrone,
      toggleCruise,
      cruise,
      crash,
      setAccent,
      accent,
    ],
  );

  useTerminalShortcut(openTerminal);
  useKonamiCode(launchDrone);
  useConsoleGreeting();

  return (
    <PlaygroundContext.Provider value={actions}>
      {children}
      {gameWindows && <DroneGame onExit={endGame} />}
      {cruise && <Platoon />}
      {crashing && <Crash onDone={() => setCrashing(false)} />}
    </PlaygroundContext.Provider>
  );
}

export function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT" ||
    // Programs that read every key themselves, such as vim in the terminal.
    target.closest("[data-captures-keys]") !== null
  );
}

function useTerminalShortcut(openTerminal: (via: "keyboard") => void) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTyping(event.target)) return;
      if (!TERMINAL_KEYS.has(event.key)) return;
      event.preventDefault();
      openTerminal("keyboard");
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openTerminal]);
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
      "background:#1793d1;color:#fff;font-weight:600;padding:2px 6px;border-radius:3px",
      "color:inherit",
    );
  }, []);
}
