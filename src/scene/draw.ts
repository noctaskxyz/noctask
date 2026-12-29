/*
 * Pictures made of dots. A scene is painted on a very small canvas, one pixel per dot, and CSS shows it large through a mask of squares.
 * Solid things are simple shapes with flat shading: faces are turned, sorted by distance and filled. No picture files, no libraries.
 */
export type RGB = readonly [number, number, number];
export const TONE = {
  lime: [204, 255, 0], violet: [167, 139, 250], pink: [244, 114, 182], teal: [46, 230, 200], orange: [251, 146, 60], blue: [96, 165, 250], white: [235, 235, 238], grey: [120, 120, 126], dim: [58, 58, 64],
} as const satisfies Record<string, RGB>;
export type Tone = keyof typeof TONE;
export type Vec = readonly [number, number, number];
/** Pointer inside the picture, from -1 to 1, eased; `on` goes from 0 to 1 while the pointer is there. */
export type Pointer = { x: number; y: number; on: number };
export type Scene = (d: Draw, t: number, p: Pointer) => void;

const LIGHT: Vec = [-0.42, 0.72, 0.55];
const mix = (c: RGB, k: number, a = 1) => `rgba(${Math.min(255, c[0] * k) | 0},${Math.min(255, c[1] * k) | 0},${Math.min(255, c[2] * k) | 0},${a})`;

type Face = { pts: [number, number][]; z: number; fill: string; edge: string | null };
export class Draw {
  private faces: Face[] = [];
  private yaw = 0;
  private pitch = 0;
  private zoom = 1;
  private cx = 0;
  private cy = 0;
  constructor(readonly c: CanvasRenderingContext2D, readonly w: number, readonly h: number) {}

  /** Sets where the viewer stands. The authored space is about 170 wide and 100 high around the origin. */
  look(yaw: number, pitch: number, at: [number, number] = [0.5, 0.5], fit: [number, number] = [170, 100]) {
    this.yaw = yaw;
    this.pitch = pitch;
    this.zoom = Math.min(this.w / fit[0], this.h / fit[1]);
    this.cx = this.w * at[0];
    this.cy = this.h * at[1];
  }
  private turn([x, y, z]: Vec): Vec {
    const [cy, sy, cp, sp] = [Math.cos(this.yaw), Math.sin(this.yaw), Math.cos(this.pitch), Math.sin(this.pitch)];
    const [x1, z1] = [x * cy + z * sy, -x * sy + z * cy];
    return [x1, y * cp - z1 * sp, y * sp + z1 * cp];
  }
  at(v: Vec): [number, number, number] {
    const [x, y, z] = this.turn(v);
    const k = (this.zoom * 420) / (420 - z);
    return [this.cx + x * k, this.cy - y * k, z];
  }
  /** A flat face. `lit` replaces the shading, for things that shine by themselves. */
  face(pts: Vec[], color: RGB, o: { lit?: number; edge?: boolean; alpha?: number; both?: boolean } = {}) {
    const q = pts.map((p) => this.at(p));
    const area = q.reduce((s, a, i) => { const b = q[(i + 1) % q.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0);
    if (area > 0 && !o.both) return; // seen from behind
    const [a, b, c] = pts;
    const [u, v] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const len = Math.hypot(...n) || 1;
    const l = o.lit ?? 0.16 + 0.8 * Math.max(0, (n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]) / len);
    this.faces.push({ pts: q.map((x) => [x[0], x[1]]), z: q.reduce((s, x) => s + x[2], 0) / q.length, fill: mix(color, l, o.alpha), edge: o.edge === false ? null : mix(color, Math.min(1.1, l + 0.28), o.alpha) });
  }
  box([x, y, z]: Vec, [w, h, d]: Vec, color: RGB, o: Parameters<Draw["face"]>[2] = {}) {
    const [a, b, e, f, g, k] = [x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - d / 2, z + d / 2];
    this.face([[a, e, k], [b, e, k], [b, f, k], [a, f, k]], color, o);
    this.face([[b, e, g], [a, e, g], [a, f, g], [b, f, g]], color, o);
    this.face([[a, f, k], [b, f, k], [b, f, g], [a, f, g]], color, o);
    this.face([[a, e, g], [b, e, g], [b, e, k], [a, e, k]], color, o);
    this.face([[b, e, k], [b, e, g], [b, f, g], [b, f, k]], color, o);
    this.face([[a, e, g], [a, e, k], [a, f, k], [a, f, g]], color, o);
  }
  /** A round solid. `axis` is the way it points; `r2` makes it a cone. */
  drum([x, y, z]: Vec, r: number, len: number, color: RGB, axis: "x" | "y" | "z" = "y", o: Parameters<Draw["face"]>[2] & { n?: number; r2?: number; turn?: number } = {}) {
    const n = o.n ?? 20;
    const p = (i: number, end: number): Vec => {
      const a = (i / n) * Math.PI * 2 + (o.turn ?? 0);
      const k = end > 0 ? (o.r2 ?? r) : r;
      const [u, v] = [Math.cos(a) * k, Math.sin(a) * k];
      const s = (end * len) / 2;
      return axis === "y" ? [x + u, y + s, z - v] : axis === "x" ? [x + s, y + u, z + v] : [x + u, y + v, z + s];
    };
    const ring = [...Array(n).keys()];
    for (const i of ring) this.face([p(i, -1), p(i + 1, -1), p(i + 1, 1), p(i, 1)], color, { edge: false, ...o });
    this.face(ring.map((i) => p(i, 1)), color, o);
    this.face(ring.map((i) => p(-i, -1)), color, o);
  }
  line(pts: Vec[], color: RGB, k = 0.8, width = 1) {
    const q = pts.map((p) => this.at(p));
    this.c.strokeStyle = mix(color, k);
    this.c.lineWidth = width;
    this.c.beginPath();
    q.forEach((x, i) => (i ? this.c.lineTo(x[0], x[1]) : this.c.moveTo(x[0], x[1])));
    this.c.stroke();
  }
  dot(v: Vec, color: RGB, k = 1, size = 1.4) {
    const [x, y] = this.at(v);
    this.c.fillStyle = mix(color, k);
    this.c.fillRect(x - size / 2, y - size / 2, size, size);
  }
  /** A floor of thin lines that fades with distance. */
  floor(y: number, color: RGB, size = 90, step = 15) {
    for (let i = -size; i <= size; i += step) {
      this.line([[i, y, -size], [i, y, size]], color, 0.16);
      this.line([[-size, y, i], [size, y, i]], color, 0.16);
    }
  }
  /** Paints the collected faces, far ones first. */
  flush() {
    this.faces.sort((a, b) => a.z - b.z);
    for (const f of this.faces) {
      this.c.beginPath();
      f.pts.forEach((p, i) => (i ? this.c.lineTo(p[0], p[1]) : this.c.moveTo(p[0], p[1])));
      this.c.closePath();
      this.c.fillStyle = f.fill;
      this.c.fill();
      if (f.edge) {
        this.c.strokeStyle = f.edge;
        this.c.lineWidth = 0.8;
        this.c.stroke();
      }
    }
    this.faces = [];
  }
  fill(x: number, y: number, w: number, h: number, color: RGB, k = 1, a = 1) {
    this.c.fillStyle = mix(color, k, a);
    this.c.fillRect(x, y, w, h);
  }
  glow(x: number, y: number, r: number, color: RGB, a: number) {
    const g = this.c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, mix(color, 1, a));
    g.addColorStop(1, mix(color, 1, 0));
    this.c.fillStyle = g;
    this.c.fillRect(x - r, y - r, r * 2, r * 2);
  }
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Turns soft shades into a pattern of brighter and darker dots. */
export function dither(img: ImageData) {
  const { data, width } = img;
  for (let i = 0, n = data.length; i < n; i += 4) {
    if (!data[i + 3]) continue;
    const px = i >> 2;
    const m = (BAYER[(((px / width) | 0) & 3) * 4 + ((px % width) & 3)] / 16 - 0.47) * 58;
    data[i] = data[i] && data[i] + m * (data[i] / 255 + 0.25);
    data[i + 1] = data[i + 1] && data[i + 1] + m * (data[i + 1] / 255 + 0.25);
    data[i + 2] = data[i + 2] && data[i + 2] + m * (data[i + 2] / 255 + 0.25);
  }
}
/** The same number for the same input, between 0 and 1. */
export const chance = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
export const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
