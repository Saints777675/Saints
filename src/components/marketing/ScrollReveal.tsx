"use client";

import { useEffect } from "react";

export function ScrollReveal() {
  useEffect(() => {
    if (!("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const targets = [...document.querySelectorAll("#conteudo [data-scroll-reveal]")]
      .filter(target => target.getBoundingClientRect().top >= window.innerHeight);
    const observer = new IntersectionObserver(entries => {
      for (const { isIntersecting, target } of entries) {
        if (isIntersecting) {
          target.setAttribute("data-scroll-reveal", "shown");
          observer.unobserve(target);
        }
      }
    }, { rootMargin: "0px 0px -24px" });

    for (const target of targets) {
      target.setAttribute("data-scroll-reveal", "pending");
      observer.observe(target);
    }

    return () => {
      observer.disconnect();
      for (const target of targets) target.setAttribute("data-scroll-reveal", "");
    };
  }, []);

  return null;
}
