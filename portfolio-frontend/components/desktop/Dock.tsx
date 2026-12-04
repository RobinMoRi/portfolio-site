"use client";

import { usePlayground } from "../playground/Playground";
import { APPS, type AppId } from "../playground/types";
import { ShowAppsIcon } from "./AppIcons";
import { APP_INFO } from "./apps";

/**
 * The dock at the bottom of the screen. A dot under an icon means the app is
 * open; clicking an open app brings it to the front.
 */
export default function Dock({ onShowApps }: { onShowApps: () => void }) {
  const { windows, focused, openApp, openTerminal } = usePlayground();

  function launch(app: AppId) {
    if (app === "terminal") openTerminal("button");
    else openApp(app);
  }

  return (
    <nav
      aria-label="Dock"
      className="absolute bottom-2 left-1/2 z-[30] flex max-w-[calc(100vw-16px)] -translate-x-1/2 items-center gap-0.5 rounded-[22px] bg-[#2a2a2a]/85 p-1 shadow-[0_4px_24px_rgb(0_0_0/0.5),0_0_0_1px_rgb(255_255_255/0.08)] backdrop-blur-xl sm:gap-1.5 sm:p-2"
    >
      {APPS.map((app) => {
        const { name, icon: Icon } = APP_INFO[app];
        const running = windows[app].open;
        return (
          <button
            key={app}
            type="button"
            // The drone game delivers packages to these icons.
            data-dock-app={app}
            onClick={() => launch(app)}
            aria-label={name}
            aria-pressed={focused === app}
            className="group relative grid size-[min(2.75rem,10.5vw)] place-items-center rounded-xl transition-colors hover:bg-white/10 sm:size-14"
          >
            <Icon className="size-[min(2.25rem,8.5vw)] transition-transform group-active:scale-90 sm:size-12" />
            <span
              className={`absolute -bottom-0.5 h-1 rounded-full bg-white transition-all ${
                running ? (focused === app ? "w-3 opacity-100" : "w-1 opacity-80") : "w-0 opacity-0"
              }`}
              aria-hidden="true"
            />
            <Tooltip>{name}</Tooltip>
          </button>
        );
      })}
      <span className="mx-0.5 h-8 w-px bg-white/15 sm:mx-1 sm:h-9" aria-hidden="true" />
      <button
        type="button"
        onClick={onShowApps}
        aria-label="Show Apps"
        className="group relative grid size-[min(2.75rem,10.5vw)] place-items-center rounded-xl text-white transition-colors hover:bg-white/10 sm:size-14"
      >
        <ShowAppsIcon className="size-5 sm:size-6" />
        <Tooltip>Show Apps</Tooltip>
      </button>
    </nav>
  );
}

function Tooltip({ children }: { children: React.ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute -top-9 left-1/2 hidden -translate-x-1/2 rounded-lg bg-[#1e1e1e]/95 px-2.5 py-1 text-xs font-bold whitespace-nowrap text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 sm:block"
    >
      {children}
    </span>
  );
}
