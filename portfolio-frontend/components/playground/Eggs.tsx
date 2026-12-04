"use client";

import { useEffect, useRef, useState } from "react";

// ── Drone ──────────────────────────────────────────────────────────────
// The Fire Inspector UAV from KTH flies across the page, dripping water.

export function Drone({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    // Fallback for reduced motion, where the animation doesn't run and never ends.
    const timer = window.setTimeout(onDone, 6000);
    return () => window.clearTimeout(timer);
  }, [onDone]);

  return (
    <div
      aria-hidden="true"
      className="drone-flight pointer-events-none fixed top-0 left-0 z-50 text-accent"
      onAnimationEnd={onDone}
    >
      <svg width="120" height="110" viewBox="0 0 120 110" fill="none">
        {/* rotors */}
        <ellipse className="rotor" cx="18" cy="14" rx="16" ry="2.5" fill="currentColor" opacity="0.7" />
        <ellipse className="rotor" cx="102" cy="14" rx="16" ry="2.5" fill="currentColor" opacity="0.7" />
        {/* arms and masts */}
        <path d="M18 14v8M102 14v8M18 22h84" stroke="#e8e6e3" strokeWidth="3" strokeLinecap="round" />
        {/* body */}
        <rect x="40" y="18" width="40" height="18" rx="6" fill="#e8e6e3" />
        <circle cx="52" cy="27" r="3" fill="#0c0c0d" />
        <circle cx="68" cy="27" r="3" fill="#0c0c0d" />
        {/* water */}
        <circle className="drip" cx="54" cy="44" r="2.5" fill="#5ab0ff" />
        <circle className="drip" cx="60" cy="40" r="2" fill="#5ab0ff" style={{ animationDelay: "200ms" }} />
        <circle className="drip" cx="66" cy="44" r="2.5" fill="#5ab0ff" style={{ animationDelay: "400ms" }} />
      </svg>
    </div>
  );
}

// ── Cruise control ─────────────────────────────────────────────────────
// Three cars follow the cursor, or a finger on touch screens. Each one only
// looks at the car in front of it and keeps a set gap: the
// predecessor-following topology from the thesis.

const CARS = 3;
const GAP = 26;
const GAIN = 0.18;

export function Platoon() {
  const carRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const leader = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const cars = Array.from({ length: CARS }, () => ({ ...leader, angle: 0 }));
    let frame = 0;

    function onPointer(event: PointerEvent) {
      leader.x = event.clientX;
      leader.y = event.clientY;
    }

    // A phone stops sending pointer events once it takes a drag as a scroll;
    // touch events keep coming.
    function onTouch(event: TouchEvent) {
      const touch = event.touches[0];
      if (!touch) return;
      leader.x = touch.clientX;
      leader.y = touch.clientY;
    }

    function step() {
      cars.forEach((car, index) => {
        const target = index === 0 ? leader : cars[index - 1];
        const dx = target.x - car.x;
        const dy = target.y - car.y;
        const distance = Math.hypot(dx, dy);
        const gap = index === 0 ? GAP * 0.6 : GAP;

        if (distance > gap) {
          const move = (distance - gap) * GAIN;
          car.x += (dx / distance) * move;
          car.y += (dy / distance) * move;
          car.angle = Math.atan2(dy, dx);
        }

        const element = carRefs.current[index];
        if (element) {
          element.style.transform = `translate(${car.x - 7}px, ${car.y - 4}px) rotate(${car.angle}rad)`;
        }
      });
      frame = requestAnimationFrame(step);
    }

    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("pointermove", onPointer);
    window.addEventListener("touchmove", onTouch, { passive: true });
    frame = requestAnimationFrame(step);
    return () => {
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("touchmove", onTouch);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-50">
      {Array.from({ length: CARS }, (_, index) => (
        <div
          key={index}
          ref={(element) => {
            carRefs.current[index] = element;
          }}
          className="absolute top-0 left-0 h-2 w-3.5 rounded-[3px] bg-accent shadow-[0_0_12px_var(--accent)]"
          style={{ opacity: 1 - index * 0.22 }}
        />
      ))}
    </div>
  );
}

// ── rm -rf / and Power Off ─────────────────────────────────────────────
// A fake shutdown and reboot, in systemd's style. Nothing is deleted.

const CRASH_LINES = [
  "[  OK  ] Stopped target Graphical Interface.",
  "[  OK  ] Stopped portfolio.service - Robin's portfolio.",
  "[  OK  ] Unmounted /home/robin/projects.",
  "[FAILED] Failed to unmount /home/robin/ego: Device or resource busy",
  "         Reached target System Power Off.",
  "",
  "romori login: rebooting ...",
  "",
  ":: Running early hook [udev]",
  "[  OK  ] Started portfolio.service - Robin's portfolio.",
  "[  OK  ] Reached target Graphical Interface.",
  "",
  "Nice try. 🙂",
];

export function Crash({ onDone }: { onDone: () => void }) {
  const [shown, setShown] = useState(0);

  useEffect(() => {
    if (shown < CRASH_LINES.length) {
      const timer = window.setTimeout(() => setShown((count) => count + 1), shown < 5 ? 220 : 380);
      return () => window.clearTimeout(timer);
    }
    const done = window.setTimeout(onDone, 1400);
    return () => window.clearTimeout(done);
  }, [shown, onDone]);

  return (
    <div
      role="alert"
      className="fixed inset-0 z-[60] overflow-hidden bg-black p-6 font-mono text-sm leading-relaxed text-[#d6d6d6] sm:p-10"
    >
      {CRASH_LINES.slice(0, shown).map((line, index) => (
        <div key={index}>
          {line.startsWith("[  OK  ]") ? (
            <>
              [<span className="text-[#8ae234]">  OK  </span>]{line.slice(8)}
            </>
          ) : line.startsWith("[FAILED]") ? (
            <>
              [<span className="text-[#ef2929]">FAILED</span>]{line.slice(8)}
            </>
          ) : (
            line || " "
          )}
        </div>
      ))}
      <span className="cursor-blink">▌</span>
    </div>
  );
}
