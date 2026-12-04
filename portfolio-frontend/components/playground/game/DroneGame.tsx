"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { track } from "@/lib/analytics";

import { APPS, type AppId } from "../types";
import {
  appName,
  DROP_SECONDS,
  type GameState,
  type Input,
  LIVES,
  newGame,
  type Rect,
  report,
  type Report,
  ROUND_SECONDS,
  step,
  type World,
} from "./engine";

/** Height of the top bar, which the drones stay below. */
const TOP_BAR = 32;
const BEST_KEY = "uav-courier-best";

/**
 * UAV Courier, the drone game. Covers the desktop while it runs; the dock
 * underneath stays visible, because the apps in it are where packages go.
 * The rules live in engine.ts; this draws them and reads the keys.
 */
export default function DroneGame({ onExit }: { onExit: () => void }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [screen, setScreen] = useState<"intro" | "playing" | "over">("intro");
  const [best, setBest] = useState(() => readBest());
  const [result, setResult] = useState<Report | null>(null);
  const game = useRef<GameState | null>(null);
  const world = useRef<World | null>(null);
  const input = useRef<Input>({ x: 0, y: 0, boost: false, pointer: null });
  const keys = useRef(new Set<string>());
  // What to draw this frame. The game state changes in place, so each
  // frame passes a new wrapper to make React draw again.
  const [view, setView] = useState<{ state: GameState; world: World } | null>(null);

  const start = useCallback(() => {
    world.current = measure();
    game.current = newGame(world.current);
    setView({ state: game.current, world: world.current });
    keys.current.clear();
    input.current = { x: 0, y: 0, boost: false, pointer: null };
    setResult(null);
    setScreen("playing");
  }, []);

  // Keys go to the game, not to the page's shortcuts (see isTyping).
  useEffect(() => {
    rootRef.current?.focus();
  }, [screen]);

  // The game loop: move everything on, then draw it.
  useEffect(() => {
    if (screen !== "playing") return;
    let frame = 0;
    let last = performance.now();

    function onResize() {
      world.current = measure();
    }

    function tick(now: number) {
      // A long pause (a hidden tab) counts as one short frame.
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const state = game.current;
      if (state && world.current) {
        readKeys(keys.current, input.current);
        step(state, input.current, dt, world.current);
        input.current.boost = false;
        if (state.phase === "over") {
          const final = report(state);
          setResult(final);
          setScreen("over");
          if (final.score > readBest()) {
            saveBest(final.score);
            setBest(final.score);
          }
          track("game_played", {
            score: final.score,
            delivered: final.delivered,
            hallucinations: final.hallucinations,
            beat_agent: final.beatAgent,
          });
          return;
        }
      }
      if (state && world.current) setView({ state, world: world.current });
      frame = requestAnimationFrame(tick);
    }

    window.addEventListener("resize", onResize);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", onResize);
    };
  }, [screen]);

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      return onExit();
    }
    if (screen !== "playing") {
      if (event.key === "Enter" || event.key === " " || event.key.toLowerCase() === "r") {
        event.preventDefault();
        start();
      }
      return;
    }
    if (event.key === " " && !event.repeat) input.current.boost = true;
    keys.current.add(event.key.toLowerCase());
    if (event.key.startsWith("Arrow") || event.key === " ") event.preventDefault();
  }

  function onKeyUp(event: React.KeyboardEvent) {
    keys.current.delete(event.key.toLowerCase());
  }

  function onPointer(event: React.PointerEvent) {
    if (screen !== "playing") return;
    if ((event.target as HTMLElement).closest("button")) return;
    if (event.type === "pointerdown") event.currentTarget.setPointerCapture(event.pointerId);
    if (event.buttons === 0 && event.type !== "pointerdown") return;
    input.current.pointer = { x: event.clientX, y: event.clientY };
  }

  function onPointerUp() {
    input.current.pointer = null;
  }

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      data-captures-keys
      role="application"
      aria-label="UAV Courier, a drone game. Press Escape to quit."
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      onPointerDown={onPointer}
      onPointerMove={onPointer}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      className="fixed inset-0 z-[55] touch-none overflow-hidden outline-none select-none"
    >
      {screen === "playing" && view && <Field state={view.state} world={view.world} best={best} />}
      {screen === "playing" && (
        <button
          type="button"
          onClick={onExit}
          aria-label="Quit the game"
          className="absolute top-11 left-3 z-10 flex items-center gap-1.5 rounded-full bg-[#1e1e1e]/90 px-3 py-1.5 text-xs font-bold text-white shadow-lg hover:bg-[#2a2a2a]"
        >
          ✕ <span className="pointer-coarse:hidden">Quit</span> <Key>{KEYS.escape}</Key>
        </button>
      )}

      {screen === "intro" && (
        <Card>
          <h2 className="text-xl font-extrabold">UAV Courier</h2>
          <p className="mt-1 text-sm text-white/60">The Fire Inspector UAV has a new job.</p>
          <ul className="mt-4 space-y-2 text-sm text-white/85">
            <li>📨 Read the order. It&apos;s a prompt: work out which app it belongs to.</li>
            <li>📦 Grab the package and hover over that app in the dock to deliver it.</li>
            <li>🤖 Race agent-v1, an AI drone that sometimes hallucinates.</li>
            <li>
              💬 Dodge the pop-ups. {LIVES} lives, {ROUND_SECONDS} seconds.
            </li>
          </ul>
          <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-white/60 pointer-coarse:hidden">
            <span>
              <Key>←↑↓→</Key> or <Key>WASD</Key> fly
            </span>
            <span>
              <Key>{KEYS.space}</Key> boost
            </span>
            <span>
              <Key>{KEYS.escape}</Key> quit
            </span>
          </p>
          <p className="mt-4 hidden text-xs text-white/60 pointer-coarse:block">
            Drag your finger to fly. Tap ✕ to quit.
          </p>
          <div className="mt-5 flex gap-2">
            <PrimaryButton onClick={start}>
              Start <Key>{KEYS.enter}</Key>
            </PrimaryButton>
            <SecondaryButton onClick={onExit}>
              Quit <Key>{KEYS.escape}</Key>
            </SecondaryButton>
          </div>
        </Card>
      )}

      {screen === "over" && result && <EvalReport result={result} best={best} onAgain={start} onQuit={onExit} />}
    </div>
  );
}

// ── The playing field ──────────────────────────────────────────────────

function Field({ state, world, best }: { state: GameState; world: World; best: number }) {
  const carrying = state.pkg.carriedBy === "player";
  const hoverRect = state.hover ? world.docks[state.hover.app] : null;

  return (
    <>
      {/* Score, time and lives */}
      <div className="pointer-events-none absolute top-11 left-1/2 z-10 flex -translate-x-1/2 items-center gap-3 rounded-full bg-[#1e1e1e]/90 px-4 py-1.5 font-mono text-xs whitespace-nowrap text-white shadow-lg sm:text-sm">
        <span className={state.timeLeft < 10 ? "text-[#ff7b63]" : ""}>⏱ {Math.ceil(state.timeLeft)}s</span>
        <span aria-label={`${state.lives} lives`}>
          {"♥".repeat(state.lives)}
          <span className="text-white/25">{"♥".repeat(LIVES - state.lives)}</span>
        </span>
        <span className="text-accent">you {state.score}</span>
        <span className="text-[#c061cb]">agent-v1 {state.agentScore}</span>
        {best > 0 && <span className="hidden text-white/50 sm:inline">best {best}</span>}
      </div>

      {/* The order */}
      <div className="pointer-events-none absolute top-[84px] left-1/2 z-10 w-[min(92vw,440px)] -translate-x-1/2 rounded-2xl bg-[#2a2a2a]/95 px-4 py-3 text-white shadow-[0_8px_30px_rgb(0_0_0/0.5)]">
        <p className="font-mono text-[11px] tracking-wide text-white/50 uppercase">
          Order #{state.order.id} · dispatcher
        </p>
        <p key={state.order.id} className="mt-0.5 text-sm font-bold">
          “{state.order.prompt}”
        </p>
        <p className="mt-1 text-xs text-white/60">
          {carrying
            ? "Hover over the right app in the dock to deliver."
            : state.pkg.carriedBy === "agent"
              ? "agent-v1 has the package. Catch the next one!"
              : "Fly to the 📦 to pick it up."}
        </p>
      </div>

      {/* agent-v1's trace */}
      <div className="pointer-events-none absolute top-11 right-3 z-10 hidden w-72 rounded-xl bg-black/70 p-3 font-mono text-[11px] leading-relaxed shadow-lg md:block">
        <p className="mb-1 text-white/50">agent-v1 · trace</p>
        {state.trace.map((line) => (
          <p key={line.id} className="truncate">
            <span className={TRACE_COLOURS[line.kind]}>{line.kind}</span>{" "}
            <span className="text-white/80">{line.text}</span>
          </p>
        ))}
      </div>

      {state.popups.map((popup) => (
        <div
          key={popup.id}
          className="pointer-events-none absolute top-0 left-0 flex items-center gap-3 rounded-xl bg-[#303030]/95 px-3 text-white shadow-[0_6px_20px_rgb(0_0_0/0.45),0_0_0_1px_rgb(255_255_255/0.08)]"
          style={{
            width: popup.w,
            height: popup.h,
            transform: `translate(${popup.x}px, ${popup.y}px)`,
          }}
        >
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/10 text-base">🔔</span>
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-bold">{popup.title}</span>
            <span className="block truncate text-xs text-white/60">{popup.body}</span>
          </span>
        </div>
      ))}

      {/* App names over the dock. On narrow screens every other one sits a row higher, so they don't overlap. */}
      {APPS.map((app, index) => {
        const rect = world.docks[app];
        const raised = world.width < 640 && index % 2 === 1;
        return (
          <span
            key={app}
            className="pointer-events-none absolute -translate-x-1/2 rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap text-white sm:text-[11px]"
            style={{ left: rect.x + rect.w / 2, top: rect.y - (raised ? 42 : 22) }}
          >
            {appName(app)}
          </span>
        );
      })}

      {hoverRect && state.hover && <DropRing rect={hoverRect} progress={state.hover.seconds / DROP_SECONDS} />}

      <PackageBox x={state.pkg.x} y={state.pkg.y} waiting={state.pkg.carriedBy === null} />
      <GameDrone
        x={state.agent.x}
        y={state.agent.y}
        vx={state.agent.vx}
        colour="#c061cb"
        label="agent-v1"
        dim={state.agent.stunned > 0}
      />
      <GameDrone
        x={state.player.x}
        y={state.player.y}
        vx={state.player.vx}
        colour="var(--accent)"
        label="you"
        dim={state.player.grace > 0 && Math.floor(state.player.grace * 10) % 2 === 0}
      />

      {state.flash && (
        <p
          key={state.flash.id}
          className={`game-flash pointer-events-none absolute top-[40%] left-1/2 -translate-x-1/2 rounded-full px-4 py-1.5 text-sm font-bold whitespace-nowrap shadow-lg ${
            state.flash.good ? "bg-[#26a269] text-white" : "bg-[#c01c28] text-white"
          }`}
        >
          {state.flash.text}
        </p>
      )}
    </>
  );
}

const TRACE_COLOURS = {
  thought: "text-[#c061cb]",
  action: "text-accent",
  observation: "text-[#8ae234]",
  error: "text-[#ff7b63]",
} as const;

/** The drone from the old fly-by, smaller, tilting the way it flies. */
function GameDrone(props: { x: number; y: number; vx: number; colour: string; label: string; dim: boolean }) {
  const tilt = Math.max(-14, Math.min(14, props.vx / 30));
  return (
    <div
      className="pointer-events-none absolute top-0 left-0"
      style={{
        transform: `translate(${props.x - 48}px, ${props.y - 30}px) rotate(${tilt}deg)`,
        opacity: props.dim ? 0.35 : 1,
        color: props.colour,
      }}
    >
      <svg width="96" height="64" viewBox="0 0 120 80" fill="none" aria-hidden="true">
        <ellipse className="rotor" cx="18" cy="14" rx="16" ry="2.5" fill="currentColor" opacity="0.8" />
        <ellipse className="rotor" cx="102" cy="14" rx="16" ry="2.5" fill="currentColor" opacity="0.8" />
        <path d="M18 14v8M102 14v8M18 22h84" stroke="#e8e6e3" strokeWidth="4" strokeLinecap="round" />
        <rect x="40" y="18" width="40" height="18" rx="6" fill="#e8e6e3" />
        <rect x="40" y="18" width="40" height="5" rx="2.5" fill="currentColor" />
        <circle cx="52" cy="29" r="3" fill="#0c0c0d" />
        <circle cx="68" cy="29" r="3" fill="#0c0c0d" />
      </svg>
      <span
        className="absolute top-[52px] left-1/2 -translate-x-1/2 font-mono text-[11px] font-bold whitespace-nowrap"
        style={{ transform: `translateX(-50%) rotate(${-tilt}deg)` }}
      >
        {props.label}
      </span>
    </div>
  );
}

function PackageBox({ x, y, waiting }: { x: number; y: number; waiting: boolean }) {
  return (
    <div
      className="pointer-events-none absolute top-0 left-0"
      style={{ transform: `translate(${x - 18}px, ${y - 18}px)` }}
    >
      {waiting && <span className="package-pulse absolute -inset-3 rounded-full border-2 border-[#f6d32d]" />}
      <svg
        width="36"
        height="36"
        viewBox="0 0 26 26"
        aria-hidden="true"
        className="relative drop-shadow-[0_0_8px_rgb(246_211_45/0.6)]"
      >
        <rect x="2" y="5" width="22" height="18" rx="3" fill="#e5a50a" />
        <rect x="2" y="5" width="22" height="6" rx="2" fill="#f6d32d" />
        <rect x="11" y="5" width="4" height="18" fill="#986a44" opacity="0.6" />
      </svg>
    </div>
  );
}

/** A ring around the dock icon the carrier hovers over, filling up until the drop. */
function DropRing({ rect, progress }: { rect: Rect; progress: number }) {
  const degrees = Math.min(1, progress) * 360;
  return (
    <div
      className="pointer-events-none absolute rounded-2xl p-[3px]"
      style={{
        left: rect.x - 6,
        top: rect.y - 6,
        width: rect.w + 12,
        height: rect.h + 12,
        background: `conic-gradient(var(--accent) ${degrees}deg, rgb(255 255 255 / 0.15) ${degrees}deg)`,
        WebkitMask: "linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0)",
        mask: "linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0)",
      }}
    />
  );
}

// ── The eval report ────────────────────────────────────────────────────

function EvalReport(props: { result: Report; best: number; onAgain: () => void; onQuit: () => void }) {
  const { result } = props;
  const percent = (value: number | null) => (value === null ? "–" : `${Math.round(value * 100)}%`);
  const rows: [string, string, string][] = [
    ["deliveries", String(result.delivered), String(result.agentDelivered)],
    ["accuracy", percent(result.accuracy), percent(result.agentAccuracy)],
    ["hallucinations", String(result.hallucinations), String(result.agentHallucinations)],
    ["score", String(result.score), String(result.agentScore)],
  ];
  const verdict =
    result.score === result.agentScore
      ? "A tie. Needs a bigger eval set."
      : result.beatAgent
        ? "You beat agent-v1. Ship it. 🚀"
        : "agent-v1 wins. Time to fine-tune the human.";

  return (
    <Card>
      <p className="font-mono text-xs text-white/50">$ eval courier-bench --model you --baseline agent-v1</p>
      <h2 className="mt-2 text-xl font-extrabold">Eval report</h2>
      <table className="mt-3 w-full font-mono text-sm">
        <thead>
          <tr className="text-left text-white/50">
            <th className="py-1 font-normal">metric</th>
            <th className="py-1 text-right font-normal">you</th>
            <th className="py-1 text-right font-normal">agent-v1</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, you, agent]) => (
            <tr key={name} className="border-t border-white/10">
              <td className="py-1.5 text-white/70">{name}</td>
              <td className="py-1.5 text-right text-accent">{you}</td>
              <td className="py-1.5 text-right text-[#c061cb]">{agent}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-sm">{verdict}</p>
      <p className="mt-1 text-xs text-white/50">
        Collisions with pop-ups: {result.collisions} · Your best: {props.best}
      </p>
      <div className="mt-5 flex gap-2">
        <PrimaryButton onClick={props.onAgain}>
          Play again <Key>{KEYS.enter}</Key>
        </PrimaryButton>
        <SecondaryButton onClick={props.onQuit}>
          Quit <Key>{KEYS.escape}</Key>
        </SecondaryButton>
      </div>
    </Card>
  );
}

// ── Small parts ────────────────────────────────────────────────────────

/** Key names as they're printed on the visitor's keyboard: symbols on a Mac, words elsewhere. */
const KEYS = isMac() ? { enter: "⏎", escape: "⎋", space: "␣" } : { enter: "Enter", escape: "Esc", space: "Space" };

function isMac() {
  if (typeof navigator === "undefined") return false;
  return /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
}

/** A key on the keyboard. Hidden on touch screens, which have none. */
function Key({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-md border border-white/30 bg-white/10 px-1.5 font-sans text-[14px] leading-tight font-bold text-current shadow-[0_1px_0_rgb(255_255_255/0.2)] pointer-coarse:hidden">
      {children}
    </kbd>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="absolute inset-0 grid place-items-center bg-black/45 p-4 backdrop-blur-sm">
      <div className="window-open w-[min(94vw,440px)] rounded-2xl bg-[#303030] p-6 text-white shadow-[0_12px_48px_rgb(0_0_0/0.6),0_0_0_1px_rgb(255_255_255/0.08)]">
        {children}
      </div>
    </div>
  );
}

function PrimaryButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-bold text-white transition-[filter] hover:brightness-110"
    >
      {children}
    </button>
  );
}

function SecondaryButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-2 rounded-lg bg-white/10 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-white/15"
    >
      {children}
    </button>
  );
}

// ── Measuring the screen and reading keys ──────────────────────────────

/** Finds the dock icons on the page, which are where packages are delivered. */
function measure(): World {
  const docks = {} as Record<AppId, Rect>;
  let dockTop = window.innerHeight - 90;
  for (const app of APPS) {
    const element = document.querySelector<HTMLElement>(`[data-dock-app="${app}"]`);
    const box = element?.getBoundingClientRect();
    docks[app] = box ? { x: box.left, y: box.top, w: box.width, h: box.height } : { x: -999, y: -999, w: 0, h: 0 };
    if (box) dockTop = Math.min(dockTop, box.top - 8);
  }
  return { width: window.innerWidth, height: window.innerHeight, top: TOP_BAR, dockTop, docks };
}

function readKeys(keys: Set<string>, input: Input) {
  const held = (...names: string[]) => names.some((name) => keys.has(name));
  input.x = (held("arrowright", "d") ? 1 : 0) - (held("arrowleft", "a") ? 1 : 0);
  input.y = (held("arrowdown", "s") ? 1 : 0) - (held("arrowup", "w") ? 1 : 0);
}

function readBest(): number {
  try {
    return Number(window.localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveBest(score: number) {
  try {
    window.localStorage.setItem(BEST_KEY, String(score));
  } catch {
    // Private browsing can refuse storage; the best score just isn't kept.
  }
}
