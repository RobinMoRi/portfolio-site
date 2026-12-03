"use client";

import { useEffect, useState } from "react";

import { track } from "@/lib/analytics";

import { usePlayground } from "../playground/Playground";
import { APPS } from "../playground/types";
import { CruiseIcon, DroneIcon, PowerIcon } from "./AppIcons";
import { APP_INFO } from "./apps";

type Entry = {
  name: string;
  icon: (props: { className?: string }) => React.JSX.Element;
  run: () => void;
};

/**
 * The Activities overview: every app in a grid, plus a few that aren't in
 * the dock. Type to filter, like GNOME's search.
 */
export default function AppGrid({ onClose }: { onClose: () => void }) {
  const { openApp, openTerminal, launchDrone, toggleCruise, crash } = usePlayground();
  const [query, setQuery] = useState("");

  const entries: Entry[] = [
    ...APPS.map((app) => ({
      name: APP_INFO[app].name,
      icon: APP_INFO[app].icon,
      run: () => (app === "terminal" ? openTerminal("button") : openApp(app)),
    })),
    { name: "UAV Control", icon: DroneIcon, run: launchDrone },
    { name: "Cruise Control", icon: CruiseIcon, run: () => void toggleCruise() },
    { name: "Power Off", icon: PowerIcon, run: crash },
  ];
  const visible = entries.filter((entry) => entry.name.toLowerCase().includes(query.trim().toLowerCase()));

  useEffect(() => {
    track("easter_egg_found", { egg: "activities" });
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-label="Activities"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="grid-open absolute inset-0 z-[35] flex flex-col items-center gap-8 bg-black/60 px-6 pt-10 pb-28 backdrop-blur-xl"
    >
      <input
        autoFocus
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && visible[0]) {
            visible[0].run();
            onClose();
          }
        }}
        placeholder="Type to search"
        aria-label="Search apps"
        className="w-full max-w-sm rounded-full bg-white/10 px-5 py-2 text-center text-sm text-white placeholder:text-white/50 outline-none focus:bg-white/15"
      />
      <ul className="grid w-full max-w-3xl grid-cols-[repeat(auto-fill,minmax(110px,1fr))] gap-3">
        {visible.map((entry) => (
          <li key={entry.name}>
            <button
              type="button"
              onClick={() => {
                entry.run();
                onClose();
              }}
              className="flex w-full flex-col items-center gap-2 rounded-2xl p-3 text-white transition-colors hover:bg-white/10 focus-visible:bg-white/10"
            >
              <entry.icon className="size-16 sm:size-20" />
              <span className="text-sm">{entry.name}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
