"use client";

import { useEffect, useRef } from "react";

const MIN_WEIGHT = 150;
const MAX_WEIGHT = 900;
const REACH = 420;

/**
 * A word in huge type where each letter gets heavier, and warmer in colour,
 * the closer the cursor is. Without a mouse the weights roll like a wave.
 */
export default function KineticName({ text, label }: { text: string; label: string }) {
  const lettersRef = useRef<(HTMLSpanElement | null)[]>([]);
  const letters = Array.from(text.toUpperCase());

  useEffect(() => {
    const elements = lettersRef.current.filter((element): element is HTMLSpanElement => element !== null);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      elements.forEach((element) => (element.style.fontWeight = "800"));
      return;
    }

    const weights = elements.map(() => 400);
    const pointer = { x: 0, y: 0, lastMove: -Infinity };
    let frame = 0;

    function onMove(event: PointerEvent) {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.lastMove = performance.now();
    }

    function step(time: number) {
      const idle = time - pointer.lastMove > 2500;

      elements.forEach((element, index) => {
        let target: number;
        if (idle) {
          const wave = (Math.sin(time / 650 - index * 0.7) + 1) / 2;
          target = MIN_WEIGHT + wave * (MAX_WEIGHT - MIN_WEIGHT) * 0.75;
        } else {
          const rect = element.getBoundingClientRect();
          const distance = Math.hypot(rect.left + rect.width / 2 - pointer.x, rect.top + rect.height / 2 - pointer.y);
          const closeness = Math.max(0, 1 - distance / REACH) ** 1.4;
          target = MIN_WEIGHT + closeness * (MAX_WEIGHT - MIN_WEIGHT);
        }

        weights[index] += (target - weights[index]) * 0.12;
        const heat = (weights[index] - MIN_WEIGHT) / (MAX_WEIGHT - MIN_WEIGHT);
        element.style.fontWeight = String(Math.round(weights[index]));
        element.style.color = `color-mix(in oklab, var(--accent) ${Math.round(Math.max(0, heat - 0.45) * 180)}%, var(--fg))`;
      });

      frame = requestAnimationFrame(step);
    }

    window.addEventListener("pointermove", onMove);
    frame = requestAnimationFrame(step);
    return () => {
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(frame);
    };
  }, [text]);

  return (
    <h1
      aria-label={label}
      className="text-[min(23vw,15rem,25dvh)] leading-[0.82] tracking-[-0.045em] whitespace-nowrap select-none"
    >
      {letters.map((letter, index) => (
        <span
          key={`${letter}-${index}`}
          aria-hidden="true"
          ref={(element) => {
            lettersRef.current[index] = element;
          }}
          className="inline-block"
          style={{ fontWeight: 400 }}
        >
          {letter}
        </span>
      ))}
    </h1>
  );
}
