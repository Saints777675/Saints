"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const blocks = [
  "[data-scroll-reveal]",
  ".public-frame > :is(section, form, p, .sa-links)",
  "main .sa-card", "main .sa-deal", "main > .section",
  "#workspace-content > section:not(:has(.sa-card))", ".saints-ia-focus > details",
  ".public-frame .sa-form > label", ".public-frame .accordion > details",
].join(",");

export function ScrollReveal() {
  const pathname = usePathname();
  useEffect(() => {
    if (!("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const targets = new Set<Element>();
    const observer = new IntersectionObserver(entries => {
      for (const { isIntersecting, target } of entries) {
        if (isIntersecting) {
          target.setAttribute("data-scroll-reveal", "shown");
          observer.unobserve(target);
        }
      }
    }, { rootMargin: "0px 0px -24px" });

    function register(target: Element) {
      if (targets.has(target) || target.closest("[hidden], [aria-live], [role=dialog]")) return;
      const box = target.getBoundingClientRect();
      if (!box.height || box.top < window.innerHeight || target.parentElement?.closest('[data-scroll-reveal="pending"]')) return;
      targets.add(target);
      target.setAttribute("data-scroll-reveal","pending");
      observer.observe(target);
    }
    document.querySelectorAll(blocks).forEach(register);
    const additions = new MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) {
        if (!(node instanceof Element)) continue;
        if (node.matches(blocks)) register(node);
        node.querySelectorAll(blocks).forEach(register);
      }
    });
    additions.observe(document.body,{childList:true,subtree:true});
    return () => {
      observer.disconnect();
      additions.disconnect();
      for (const target of targets) target.setAttribute("data-scroll-reveal", "");
    };
  }, [pathname]);

  return null;
}
