"use client";

import { useEffect, useRef } from "react";

const SPACING = 26;
const RADIUS = 150;
const PUSH = 30;
const SPRING = 0.14;

/**
 * A grid of dots behind the page. Dots near the cursor scatter like a drone
 * swarm and turn the accent colour, then drift back. Without a mouse the
 * "cursor" wanders slowly on its own.
 */
export default function DotField() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = 0;
    let height = 0;
    let dots: { baseX: number; baseY: number; x: number; y: number }[] = [];
    let colors = readColors();
    let frame = 0;
    let tick = 0;
    const pointer = { x: -9999, y: -9999, lastMove: 0 };

    function layout() {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas!.width = width * dpr;
      canvas!.height = height * dpr;
      canvas!.style.width = `${width}px`;
      canvas!.style.height = `${height}px`;
      context!.setTransform(dpr, 0, 0, dpr, 0, 0);

      dots = [];
      const offsetX = (width % SPACING) / 2;
      const offsetY = (height % SPACING) / 2;
      for (let y = offsetY; y < height; y += SPACING) {
        for (let x = offsetX; x < width; x += SPACING) {
          dots.push({ baseX: x, baseY: y, x, y });
        }
      }
    }

    function draw(time: number) {
      tick += 1;
      if (tick % 60 === 0) colors = readColors();

      // After a few idle seconds (or on touch screens) the cursor wanders by itself.
      const idle = time - pointer.lastMove > 3000;
      const px = idle ? width / 2 + Math.cos(time / 2400) * width * 0.32 : pointer.x;
      const py = idle ? height / 2 + Math.sin(time / 1700) * height * 0.28 : pointer.y;

      context!.clearRect(0, 0, width, height);
      const near: number[] = [];
      context!.fillStyle = colors.dot;

      dots.forEach((dot, index) => {
        const dx = dot.baseX - px;
        const dy = dot.baseY - py;
        const distance = Math.hypot(dx, dy);
        let targetX = dot.baseX;
        let targetY = dot.baseY;

        if (distance < RADIUS && distance > 0.01) {
          const force = (1 - distance / RADIUS) ** 2 * PUSH;
          targetX += (dx / distance) * force;
          targetY += (dy / distance) * force;
          if (distance < RADIUS * 0.7) near.push(index);
        }

        dot.x += (targetX - dot.x) * SPRING;
        dot.y += (targetY - dot.y) * SPRING;
        context!.fillRect(dot.x - 1, dot.y - 1, 2, 2);
      });

      context!.fillStyle = colors.accent;
      near.forEach((index) => {
        const dot = dots[index];
        context!.fillRect(dot.x - 1.5, dot.y - 1.5, 3, 3);
      });

      frame = requestAnimationFrame(draw);
    }

    function onMove(event: PointerEvent) {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.lastMove = performance.now();
    }

    layout();
    if (reduceMotion) {
      context.fillStyle = colors.dot;
      dots.forEach((dot) => context.fillRect(dot.x - 1, dot.y - 1, 2, 2));
    } else {
      frame = requestAnimationFrame(draw);
      window.addEventListener("pointermove", onMove);
    }
    window.addEventListener("resize", layout);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("resize", layout);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10" />;
}

function readColors() {
  const style = getComputedStyle(document.documentElement);
  return {
    dot: style.getPropertyValue("--dot").trim() || "#2a2826",
    accent: style.getPropertyValue("--accent").trim() || "#ff5a1f",
  };
}
