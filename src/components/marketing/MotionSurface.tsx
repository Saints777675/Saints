"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const REVEAL_SELECTOR = "[data-scroll-reveal], .home-stagger-card, .home-closing-scene";

export function MotionSurface() {
  const pathname = usePathname();

  useEffect(() => {
    const root = document.getElementById("inicio");
    if (!root) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const wall = root.querySelector<HTMLElement>(".kinetic-wall");
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

    // Progressive scroll reveal: SSR/no-JS stays 100% visible; JS enhances below-the-fold items
    const revealTargets = Array.from(root.querySelectorAll<HTMLElement>(REVEAL_SELECTOR));
    let revealObserver: IntersectionObserver | null = null;

    const revealAllImmediately = () => {
      revealObserver?.disconnect();
      revealObserver = null;
      for (const el of revealTargets) {
        el.dataset.revealed = "true";
      }
    };

    if (motion.matches || !("IntersectionObserver" in window)) {
      revealAllImmediately();
    } else {
      revealObserver = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              (entry.target as HTMLElement).dataset.revealed = "true";
              revealObserver?.unobserve(entry.target);
            }
          }
        },
        { rootMargin: "0px 0px -28px 0px", threshold: 0.06 }
      );

      const viewportCutoff = window.innerHeight * 0.94;
      for (const el of revealTargets) {
        if (el.closest("[hidden], [aria-live], [role=dialog]")) {
          el.dataset.revealed = "true";
          continue;
        }
        const rect = el.getBoundingClientRect();
        if (!rect.height || rect.top < viewportCutoff) {
          el.dataset.revealed = "true";
        } else {
          el.dataset.revealed = "pending";
          revealObserver.observe(el);
        }
      }
    }

    const onMotionChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        revealAllImmediately();
        root.style.setProperty("--scroll-progress", "0");
      }
    };
    motion.addEventListener("change", onMotionChange);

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
      revealObserver?.disconnect();
      motion.removeEventListener("change", onMotionChange);
      window.removeEventListener("scroll", onScroll);
      root.removeEventListener("pointermove", onPointerMove);
    };
  }, [pathname]);

  return null;
}
