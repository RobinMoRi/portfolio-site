"use client";

import { useSyncExternalStore } from "react";

// Stockholm time, shown like GNOME's top bar: "Thu 3 Dec 15:42".
const dateFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Stockholm",
  weekday: "short",
  day: "numeric",
  month: "short",
});
const timeFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Stockholm",
  hour: "2-digit",
  minute: "2-digit",
});

function subscribe(onChange: () => void) {
  const timer = window.setInterval(onChange, 1000);
  return () => window.clearInterval(timer);
}

function read() {
  const now = new Date();
  return `${dateFormat.format(now).replace(",", "")}  ${timeFormat.format(now)}`;
}

/** Ticks every second; the server renders an empty clock. */
export default function Clock() {
  const text = useSyncExternalStore(subscribe, read, () => "");

  return (
    <span className="tabular-nums whitespace-pre" suppressHydrationWarning>
      {text}
    </span>
  );
}
