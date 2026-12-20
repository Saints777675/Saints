"use client";

import { useEffect } from "react";

export function MotionSurface() {
  useEffect(() => {
    const root = document.getElementById("inicio");
    if (!root) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const wall = root.querySelector<HTMLElement>(".kinetic-wall");
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

    // Header glass state on scroll + subtle scroll-linked CSS custom property
    let rafId = 0;
    const updateScroll = () => {
      rafId = 0;
      const y = window.scrollY;
      root.dataset.scrolled = y > 24 ? "true" : "false";
      if (!motion.matches) {
        if (wall) {
          const rect = wall.getBoundingClientRect();
          const progress = (window.innerHeight - rect.top) / (window.innerHeight + rect.height);
          wall.style.setProperty("--wall-progress", Math.min(1, Math.max(0, progress)).toFixed(3));
        }
        const clamped = Math.min(Math.max(y / 1400, 0), 1.4);
        root.style.setProperty("--scroll-progress", clamped.toFixed(4));
      }
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(updateScroll);
    };
    updateScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    // Cursor-reactive studio spotlight on interactive surfaces
    const onPointerMove = (event: PointerEvent) => {
      if (motion.matches || !finePointer) return;
      const target = (event.target as HTMLElement | null)?.closest<HTMLElement>("[data-spotlight]");
      if (!target) return;
      const rect = target.getBoundingClientRect();
      const x = ((event.clientX - rect.left) / Math.max(rect.width, 1)) * 100;
      const y = ((event.clientY - rect.top) / Math.max(rect.height, 1)) * 100;
      target.style.setProperty("--mx", `${x.toFixed(1)}%`);
      target.style.setProperty("--my", `${y.toFixed(1)}%`);
    };

    if (!motion.matches && finePointer) {
      root.addEventListener("pointermove", onPointerMove, { passive: true });
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      root.removeEventListener("pointermove", onPointerMove);
    };
  }, []);

  return null;
}
