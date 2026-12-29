"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/*
 * Lets blocks marked `rv` rise as they come into view. Only blocks below the first screen are ever hidden, and only once this runs, so a page
 * without scripts shows everything.
 */
export function Motion() {
  const path = usePathname();
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    const all = [...document.querySelectorAll<HTMLElement>(".rv")].filter((el) => el.getBoundingClientRect().top > innerHeight * 0.95);
    for (const el of all) el.classList.add("rv-wait");
    const show = (el: Element) => el.classList.replace("rv-wait", "rv-in");
    const io = new IntersectionObserver((list) => list.forEach((e) => {
      if (!e.isIntersecting && e.boundingClientRect.top > 0) return;
      show(e.target);
      io.unobserve(e.target);
    }), { rootMargin: "0px 0px -7% 0px" });
    all.forEach((el) => io.observe(el));
    return () => {
      io.disconnect();
      all.forEach(show);
    };
  }, [path]);
  // Cards marked data-lit carry a soft light that follows the pointer.
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest?.<HTMLElement>("[data-lit]");
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${e.clientX - r.left}px`);
      el.style.setProperty("--my", `${e.clientY - r.top}px`);
    };
    document.addEventListener("pointermove", move, { passive: true });
    return () => document.removeEventListener("pointermove", move);
  }, []);
  return null;
}
