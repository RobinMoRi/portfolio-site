"use client";

import { useEffect, useRef, useState } from "react";

import { usePlayground } from "../playground/Playground";
import Clock from "./Clock";

/**
 * GNOME's top bar: the workspace pill on the left opens Activities, the clock
 * sits in the middle, and the status icons on the right open Quick Settings.
 */
export default function TopBar({ onActivities }: { onActivities: () => void }) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="relative z-[40] flex h-8 shrink-0 items-center justify-between bg-black px-1.5 text-[13px] font-bold text-white select-none">
      <button
        type="button"
        onClick={onActivities}
        aria-label="Activities"
        className="flex h-6 items-center gap-1.5 rounded-full px-3 transition-colors hover:bg-white/15"
      >
        <span className="h-2 w-6 rounded-full bg-white" />
        <span className="size-2 rounded-full bg-white/50" />
        <span className="size-2 rounded-full bg-white/50" />
      </button>

      <span className="absolute left-1/2 -translate-x-1/2 rounded-full px-3 py-0.5">
        <Clock />
      </span>

      <button
        type="button"
        onClick={() => setMenuOpen((open) => !open)}
        aria-label="System menu"
        aria-expanded={menuOpen}
        className={`flex h-6 items-center gap-2 rounded-full px-3 transition-colors hover:bg-white/15 ${menuOpen ? "bg-white/20" : ""}`}
      >
        <NetworkGlyph />
        <VolumeGlyph />
        <PowerGlyph />
      </button>

      {menuOpen && <QuickSettings onClose={() => setMenuOpen(false)} />}
    </div>
  );
}

function QuickSettings({ onClose }: { onClose: () => void }) {
  const { cruise, toggleCruise, launchDrone, crash, openTerminal } = usePlayground();
  const ref = useRef<HTMLDivElement>(null);

  // Close on a click outside the menu, or on Escape.
  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      if (!ref.current?.contains(event.target as Node) && !(event.target as HTMLElement).closest('[aria-label="System menu"]')) {
        onClose();
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  return (
    <div
      ref={ref}
      role="menu"
      aria-label="Quick settings"
      className="window-open absolute top-9 right-1.5 w-[min(340px,calc(100vw-12px))] rounded-[22px] bg-[#303030] p-3.5 font-normal shadow-[0_8px_32px_rgb(0_0_0/0.6),0_0_0_1px_rgb(255_255_255/0.08)]"
    >
      <div className="mb-3 flex items-center justify-between">
        <span className="rounded-full bg-white/10 px-3 py-1.5 text-xs">🔋 100% · fully charged by coffee</span>
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onClose();
            crash();
          }}
          aria-label="Power off"
          className="grid size-9 place-items-center rounded-full bg-white/10 hover:bg-white/20"
        >
          <PowerGlyph />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <Tile label="Cruise Control" detail={cruise ? "On" : "Off"} active={cruise} onClick={() => toggleCruise()} />
        <Tile
          label="UAV"
          detail="Launch"
          onClick={() => {
            onClose();
            launchDrone();
          }}
        />
        <Tile label="Dark Style" detail="Always" active onClick={() => undefined} />
        <Tile
          label="Terminal"
          detail="Open"
          onClick={() => {
            onClose();
            openTerminal("button");
          }}
        />
      </div>
    </div>
  );
}

function Tile({ label, detail, active, onClick }: { label: string; detail: string; active?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      role="menuitemcheckbox"
      aria-checked={Boolean(active)}
      onClick={onClick}
      className={`flex h-14 flex-col justify-center rounded-full px-4 text-left transition-[background,filter] ${
        active ? "bg-accent text-white hover:brightness-110" : "bg-white/10 hover:bg-white/15"
      }`}
    >
      <span className="text-[13px] font-bold">{label}</span>
      <span className="text-xs opacity-80">{detail}</span>
    </button>
  );
}

function NetworkGlyph() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true" fill="currentColor">
      <path d="M8 13.5 1 6a10 10 0 0 1 14 0z" />
    </svg>
  );
}

function VolumeGlyph() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true" fill="currentColor">
      <path d="M2 6h3l4-3v10L5 10H2z" />
      <path d="M11 5.5a3.5 3.5 0 0 1 0 5M12.5 3.5a6 6 0 0 1 0 9" stroke="currentColor" strokeWidth="1.4" fill="none" strokeLinecap="round" />
    </svg>
  );
}

function PowerGlyph() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true">
      <path d="M8 2v6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M4.5 4.5a5 5 0 1 0 7 0" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" />
    </svg>
  );
}
