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
  const { windows, focused, focusApp, closeApp, moveWindow, toggleMaximize } = usePlayground();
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

  const geometry: React.CSSProperties = state.maximized
    ? { left: 0, top: 0, width: "100%", height: "100%" }
    : {
        left: state.position ? `${state.position.x}px` : info.window.left,
        top: state.position ? `${state.position.y}px` : info.window.top,
        width: `min(${info.window.width}px, calc(100% - 16px))`,
        height: `min(${info.window.height}px, calc(100% - 16px))`,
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
    </section>
  );
}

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
