"use client";

import { useEffect, useRef } from "react";
import type { SceneName } from "@/scene/scenes";

/*
 * Shows one scene as a field of square dots. It is painted only while it is on the screen and the tab is visible, and stands still for visitors who
 * asked for less motion. The pointer is followed over the nearest element marked with data-stage.
 */
export function Dots({ scene, className = "", pitch = 4, glow = true, clock }: { scene: SceneName; className?: string; pitch?: number; glow?: boolean; /** Scene time in seconds, for a picture that is steered from outside. */ clock?: React.RefObject<number> }) {
  const box = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLCanvasElement>(null);
  const soft = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = box.current!;
    const canvas = main.current!;
    const stage = el.closest<HTMLElement>("[data-stage]") ?? el;
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0;
    let seen = false;
    let stop = false;
    let last = 0;
    const p = { x: 0, y: 0, on: 0, tx: 0, ty: 0, ton: 0 };
    const born = performance.now() - 2_500;
    let paint: ((now: number) => void) | null = null;

    void Promise.all([import("@/scene/draw"), import("@/scene/scenes")]).then(([{ Draw, dither }, { SCENES }]) => {
      const c = canvas.getContext("2d", { willReadFrequently: true });
      const g = soft.current?.getContext("2d");
      if (!c || stop) return;
      paint = (now) => {
        const { width: w, height: h } = canvas;
        if (!w || !h) return;
        c.clearRect(0, 0, w, h);
        SCENES[scene](new Draw(c, w, h), clock ? clock.current : (now - born) / 1000, p);
        const img = c.getImageData(0, 0, w, h);
        dither(img);
        c.putImageData(img, 0, 0);
        if (g) {
          g.clearRect(0, 0, g.canvas.width, g.canvas.height);
          g.drawImage(canvas, 0, 0, g.canvas.width, g.canvas.height);
        }
      };
      size();
      play();
    });
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - last < 30) return;
      last = now;
      const k = 0.14;
      p.x += (p.tx - p.x) * k;
      p.y += (p.ty - p.y) * k;
      p.on += (p.ton - p.on) * k;
      paint?.(now);
    };
    const play = () => {
      cancelAnimationFrame(raf);
      if (!paint || !seen || document.hidden) return;
      if (still.matches) paint(born + 6_000);
      else raf = requestAnimationFrame(loop);
    };
    const size = () => {
      const [w, h] = [Math.ceil(el.clientWidth / pitch), Math.ceil(el.clientHeight / pitch)];
      if (canvas.width === w && canvas.height === h) return;
      canvas.width = w;
      canvas.height = h;
      canvas.style.width = `${w * pitch}px`;
      canvas.style.height = `${h * pitch}px`;
      if (soft.current) {
        soft.current.width = Math.ceil(w / 2);
        soft.current.height = Math.ceil(h / 2);
      }
      if (seen) paint?.(still.matches ? born + 6_000 : performance.now());
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const r = el.getBoundingClientRect();
      p.tx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
      p.ty = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
      p.ton = 1;
    };
    const leave = () => void (p.tx = p.ty = p.ton = 0);
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; play(); }, { rootMargin: "80px" });
    const ro = new ResizeObserver(size);
    io.observe(el);
    ro.observe(el);
    stage.addEventListener("pointermove", move, { passive: true });
    stage.addEventListener("pointerleave", leave);
    document.addEventListener("visibilitychange", play);
    still.addEventListener("change", play);
    return () => {
      stop = true;
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      stage.removeEventListener("pointermove", move);
      stage.removeEventListener("pointerleave", leave);
      document.removeEventListener("visibilitychange", play);
      still.removeEventListener("change", play);
    };
  }, [scene, pitch, clock]);

  return (
    <div ref={box} className={`dots ${className}`} aria-hidden="true" data-scene={scene}>
      {glow ? <canvas ref={soft} className="dots-glow" /> : null}
      <canvas ref={main} className="dots-main" style={{ "--pitch": `${pitch}px` } as React.CSSProperties} />
    </div>
  );
}
