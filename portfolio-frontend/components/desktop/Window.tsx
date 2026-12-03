"use client";

import { useRef } from "react";

import { usePlayground } from "../playground/Playground";
import type { AppId } from "../playground/types";
import { APP_INFO } from "./apps";

type WindowProps = {
  app: AppId;
  /** Extra controls at the start of the header bar, such as a back button. */
  headerStart?: React.ReactNode;
  /** Overrides the app name in the header bar. */
  title?: string;
  children: React.ReactNode;
};

/**
 * A libadwaita-style window. Drag it by the header bar, double-click the
 * header bar to maximize it, and close it with the round button. On phones
 * every window fills the screen.
 */
export default function Window({ app, headerStart, title, children }: WindowProps) {
  const { windows, focused, focusApp, closeApp, moveWindow, resizeWindow, toggleMaximize } = usePlayground();
  const ref = useRef<HTMLElement>(null);
  const state = windows[app];
  const info = APP_INFO[app];
  const isFocused = focused === app;

  function startDrag(event: React.PointerEvent<HTMLElement>) {
    const element = ref.current;
    const parent = element?.offsetParent as HTMLElement | null;
    if (!element || !parent || state.maximized || event.button !== 0) return;
    if ((event.target as HTMLElement).closest("button, a, input")) return;
    if (window.matchMedia("(max-width: 639px)").matches) return;

    const start = element.getBoundingClientRect();
    const bounds = parent.getBoundingClientRect();
    const offsetX = event.clientX - start.left;
    const offsetY = event.clientY - start.top;
    let position = { x: start.left - bounds.left, y: start.top - bounds.top };

    const header = event.currentTarget;
    header.setPointerCapture(event.pointerId);

    function onMove(moveEvent: PointerEvent) {
      position = {
        x: Math.min(Math.max(moveEvent.clientX - bounds.left - offsetX, 80 - start.width), bounds.width - 80),
        y: Math.min(Math.max(moveEvent.clientY - bounds.top - offsetY, 0), bounds.height - 46),
      };
      element!.style.left = `${position.x}px`;
      element!.style.top = `${position.y}px`;
    }

    function onUp() {
      header.removeEventListener("pointermove", onMove);
      header.removeEventListener("pointerup", onUp);
      moveWindow(app, position);
    }

    header.addEventListener("pointermove", onMove);
    header.addEventListener("pointerup", onUp);
  }

  function startResize(event: React.PointerEvent<HTMLElement>, edge: Edge) {
    const element = ref.current;
    const parent = element?.offsetParent as HTMLElement | null;
    if (!element || !parent || state.maximized || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    focusApp(app);

    const start = element.getBoundingClientRect();
    const bounds = parent.getBoundingClientRect();
    const startX = event.clientX;
    const startY = event.clientY;
    let box = { x: start.left - bounds.left, y: start.top - bounds.top, width: start.width, height: start.height };

    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);

    function onMove(moveEvent: PointerEvent) {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      const right = start.right - bounds.left;
      const bottom = start.bottom - bounds.top;
      let { x, y, width, height } = { x: start.left - bounds.left, y: start.top - bounds.top, width: start.width, height: start.height };

      if (edge.includes("e")) width = Math.min(Math.max(start.width + dx, MIN_WIDTH), bounds.width - x);
      if (edge.includes("s")) height = Math.min(Math.max(start.height + dy, MIN_HEIGHT), bounds.height - y);
      if (edge.includes("w")) {
        x = Math.min(Math.max(x + dx, 0), right - MIN_WIDTH);
        width = right - x;
      }
      if (edge.includes("n")) {
        y = Math.min(Math.max(y + dy, 0), bottom - MIN_HEIGHT);
        height = bottom - y;
      }

      box = { x, y, width, height };
      element!.style.left = `${x}px`;
      element!.style.top = `${y}px`;
      element!.style.width = `${width}px`;
      element!.style.height = `${height}px`;
    }

    function onUp() {
      handle.removeEventListener("pointermove", onMove);
      handle.removeEventListener("pointerup", onUp);
      resizeWindow(app, { x: box.x, y: box.y }, { width: box.width, height: box.height });
    }

    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", onUp);
  }

  // Until the visitor moves or resizes it, the window uses its default size,
  // shrunk to fit the desktop, and its default spot, nudged so it stays fully
  // on screen. On phones the CSS classes below make every window fill the screen.
  const defaultWidth = `min(${info.window.width}px, calc(100% - 16px))`;
  const defaultHeight = `min(${info.window.height}px, calc(100% - ${info.window.top} - 12px))`;
  const geometry: React.CSSProperties = state.maximized
    ? { left: 0, top: 0, width: "100%", height: "100%" }
    : {
        left: state.position
          ? `${state.position.x}px`
          : `max(8px, min(${info.window.left}, calc(100% - ${defaultWidth} - 8px)))`,
        top: state.position ? `${state.position.y}px` : info.window.top,
        width: state.size ? `${state.size.width}px` : defaultWidth,
        height: state.size ? `${state.size.height}px` : defaultHeight,
      };

  return (
    <section
      ref={ref}
      role="dialog"
      aria-label={title ?? info.name}
      onPointerDown={() => focusApp(app)}
      style={{ ...geometry, zIndex: state.z }}
      className={`window-open absolute flex flex-col overflow-hidden bg-surface text-fg max-sm:inset-0! max-sm:h-full! max-sm:w-full! max-sm:rounded-none ${
        state.maximized ? "rounded-none" : "rounded-xl"
      } ${isFocused ? "shadow-[0_12px_40px_rgb(0_0_0/0.55),0_0_0_1px_rgb(255_255_255/0.1)]" : "shadow-[0_4px_16px_rgb(0_0_0/0.4),0_0_0_1px_rgb(255_255_255/0.07)]"}`}
    >
      <header
        onPointerDown={startDrag}
        onDoubleClick={(event) => {
          if (!(event.target as HTMLElement).closest("button, a, input")) toggleMaximize(app);
        }}
        className={`relative flex h-[46px] shrink-0 touch-none items-center justify-between gap-2 px-1.5 select-none ${
          isFocused ? "bg-headerbar" : "bg-surface"
        }`}
      >
        <div className="z-10 flex items-center gap-1">{headerStart}</div>
        <h2
          className={`pointer-events-none absolute inset-x-24 truncate text-center text-[13px] font-bold ${
            isFocused ? "text-fg" : "text-faint"
          }`}
        >
          {title ?? info.name}
        </h2>
        <button
          type="button"
          onClick={() => closeApp(app)}
          aria-label={`Close ${info.name}`}
          className="z-10 mr-1 grid size-6 place-items-center rounded-full bg-white/10 text-fg transition-colors hover:bg-white/15 active:bg-white/25"
        >
          <svg viewBox="0 0 16 16" className="size-3" aria-hidden="true">
            <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
      </header>
      <div className="min-h-0 flex-1">{children}</div>

      {!state.maximized &&
        EDGES.map((edge) => (
          <span
            key={edge}
            aria-hidden="true"
            onPointerDown={(event) => startResize(event, edge)}
            onDoubleClick={(event) => event.stopPropagation()}
            className={`absolute z-20 touch-none max-sm:hidden ${EDGE_CLASSES[edge]}`}
          />
        ))}
    </section>
  );
}

// ── Resizing ───────────────────────────────────────────────────────────
// Invisible handles along every edge and corner, a few pixels wide.

const MIN_WIDTH = 320;
const MIN_HEIGHT = 220;

type Edge = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

const EDGES: Edge[] = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];

const EDGE_CLASSES: Record<Edge, string> = {
  n: "top-0 left-3 right-3 h-1.5 cursor-ns-resize",
  s: "bottom-0 left-3 right-3 h-1.5 cursor-ns-resize",
  e: "right-0 top-3 bottom-3 w-1.5 cursor-ew-resize",
  w: "left-0 top-3 bottom-3 w-1.5 cursor-ew-resize",
  ne: "top-0 right-0 size-3 cursor-nesw-resize",
  nw: "top-0 left-0 size-3 cursor-nwse-resize",
  se: "bottom-0 right-0 size-3 cursor-nwse-resize",
  sw: "bottom-0 left-0 size-3 cursor-nesw-resize",
};

/** A flat header bar button, such as Back. */
export function HeaderButton({
  onClick,
  label,
  children,
}: {
  onClick: () => void;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="grid h-[34px] min-w-[34px] place-items-center rounded-md px-2 text-fg transition-colors hover:bg-white/10 active:bg-white/15"
    >
      {children}
    </button>
  );
}

export function BackIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true">
      <path d="M10 3L5 8l5 5" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
