import { chance, ease, TONE as T, type Draw, type Pointer, type RGB, type Scene, type Vec } from "@/scene/draw";

/* Our own pictures of a night shift: a city, a clock tower, a desk, tools of an office at night, and a sunrise. */
const TAU = Math.PI * 2;
const sway = (p: Pointer, yaw = -0.5, pitch = 0.32) => [yaw + p.x * 0.28, pitch - p.y * 0.14] as const;
const paper = (d: Draw, [x, y, z]: Vec, w: number, h: number, tone: RGB, lines = 4, k = 0.75) => {
  d.box([x, y, z], [w, h, 1], tone, { lit: k });
  for (let i = 0; i < lines; i++) d.box([x - w * 0.08 * (i % 2), y + h * 0.32 - (i * h * 0.62) / lines, z + 1], [w * (0.72 - 0.16 * (i % 3)), h * 0.045, 0.6], T.dim, { lit: 0.35, edge: false });
};
function dial(d: Draw, c: Vec, r: number, tone: RGB, h: number, m: number, k = 1) {
  d.drum(c, r, 5, tone, "z", { n: 28 });
  d.drum([c[0], c[1], c[2] + 3], r * 0.84, 1, T.dim, "z", { n: 28, lit: 0.32 });
  for (let i = 0; i < 12; i++) d.box([c[0] + Math.sin((i / 12) * TAU) * r * 0.7, c[1] + Math.cos((i / 12) * TAU) * r * 0.7, c[2] + 4.5], [i % 3 ? 1.4 : 3, i % 3 ? 1.4 : 3, 1], tone, { lit: k, edge: false });
  const hand = (turn: number, len: number, color: RGB) => {
    const [s, q] = [Math.sin(turn * TAU), Math.cos(turn * TAU)];
    const w = 1.3;
    d.face([[c[0] - q * w, c[1] + s * w, c[2] + 6], [c[0] + q * w, c[1] - s * w, c[2] + 6], [c[0] + s * len + q * w * 0.6, c[1] + q * len - s * w * 0.6, c[2] + 6], [c[0] + s * len - q * w * 0.6, c[1] + q * len + s * w * 0.6, c[2] + 6]], color, { lit: 1.05, both: true, edge: false });
  };
  hand(h / 12, r * 0.42, T.white);
  hand(m / 60, r * 0.64, T.lime);
}

/* ---------- hero: the city at night, a clock tower and its lamp ---------- */
export const city: Scene = (d, t, p) => {
  const { w, h, c } = d;
  const now = new Date();
  const [mx, my] = [w * (0.5 + p.x / 2), h * (0.5 + p.y / 2)];
  for (let i = 0; i < 90; i++) {
    const [x, y] = [chance(i) * w, chance(i + 500) * h * 0.55];
    const k = 0.25 + 0.5 * Math.abs(Math.sin(t * (0.3 + chance(i + 9)) + i));
    const near = Math.max(0, 1 - Math.hypot(x - mx, y - my) / 26) * p.on;
    d.fill(x, y, 1, 1, near > 0.1 ? T.lime : chance(i + 77) > 0.8 ? T.violet : T.white, k + near);
  }
  // The tower stands on the left, the lamp turns by itself until a pointer leads it.
  const tx = w * (w < 140 ? 0.22 : 0.24);
  const r = Math.max(12, Math.min(w * 0.05, h * 0.088));
  const top = h * 0.3;
  const idle = Math.sin(t * 0.25) * 0.5 + 0.12;
  const lead = Math.atan2(my - (top - r * 1.7), mx - tx);
  const beam = idle * (1 - p.on) + lead * p.on;
  const [lx, ly] = [tx, top - r * 1.62];
  const reach = w * 1.1;
  c.save();
  c.globalCompositeOperation = "lighter";
  const g = c.createRadialGradient(lx, ly, 2, lx, ly, reach);
  g.addColorStop(0, "rgba(204,255,0,.5)");
  g.addColorStop(0.35, "rgba(204,255,0,.13)");
  g.addColorStop(1, "rgba(204,255,0,0)");
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(lx, ly);
  c.lineTo(lx + Math.cos(beam - 0.1) * reach, ly + Math.sin(beam - 0.1) * reach);
  c.lineTo(lx + Math.cos(beam + 0.1) * reach, ly + Math.sin(beam + 0.1) * reach);
  c.fill();
  c.restore();
  // Three rows of buildings. The nearer the pointer, the more people are awake.
  const rows: [number, number, RGB, number][] = [[0.42, 0.16, T.dim, 0.5], [0.52, 0.2, T.violet, 0.42], [0.63, 0.24, T.blue, 0.3]];
  rows.forEach(([base, tall, tone, k], n) => {
    const shift = p.x * (n + 1) * -1.6;
    for (let x = -8, i = 0; x < w + 8; i++) {
      const bw = 9 + chance(i + n * 40) * 12;
      const bh = h * (tall * (0.35 + 0.75 * chance(i * 3 + n * 91)));
      const y = h * base - bh;
      const bx = Math.round(x + shift);
      d.fill(bx, y, bw - 1, h - y, [0, 0, 0], 1);
      const f = c.createLinearGradient(0, y, 0, y + h * 0.3);
      f.addColorStop(0, `rgba(${tone[0]},${tone[1]},${tone[2]},${k})`);
      f.addColorStop(1, `rgba(${tone[0]},${tone[1]},${tone[2]},0)`);
      c.fillStyle = f;
      c.fillRect(bx, y, bw - 1, h * 0.3);
      d.fill(bx, y, bw - 1, 1, tone, 0.9);
      if (chance(i + n * 13) > 0.72) d.fill(bx + bw / 2, y - 5, 1, 5, tone, 0.6);
      for (let yy = y + 3; yy < h * base + h * 0.12; yy += 4) for (let xx = bx + 2; xx < bx + bw - 3; xx += 3) {
        const id = Math.round(xx - shift) * 7 + Math.round(yy) * 131 + n;
        const near = Math.max(0, 1 - Math.hypot(xx - mx, yy - my) / 30) * p.on;
        const on = chance(id + Math.floor(t * 0.12 + chance(id) * 8)) > 0.9 - near * 0.6;
        if (on) d.fill(xx, yy, 1.4, 1.8, near > 0.15 ? T.lime : chance(id + 3) > 0.5 ? T.orange : T.white, 0.55 + near * 0.6);
      }
      x += bw;
    }
  });
  // tower
  const bw = r * 1.25;
  d.fill(tx - bw, top - r * 0.4, bw * 2, h, [0, 0, 0], 1);
  for (let y = top - r * 0.4; y < h; y += 1) {
    const f = Math.max(0, 1 - (y - top) / (h * 0.62));
    d.fill(tx - bw, y, 1, 1, T.white, 0.8 * f);
    d.fill(tx + bw - 1, y, 1, 1, T.white, 0.8 * f);
    if (Math.round(y - top) % 9 === 0 && y > top + r * 1.3) d.fill(tx - bw + 2, y, bw * 2 - 4, 1, T.grey, 0.7 * f);
  }
  for (let y = top + r * 1.6, i = 0; y < h * 0.66; y += 9, i++) for (const x of [-0.5, 0, 0.5]) d.fill(tx + x * bw - 1, y, 2.4, 4, T.orange, chance(i * 3 + x * 2 + Math.floor(t / 7)) > 0.45 ? 0.95 : 0.2);
  d.fill(tx - bw - 2, top - r * 1.18, bw * 2 + 4, 2, T.white, 0.9);
  c.fillStyle = "rgba(150,150,158,.9)";
  c.beginPath();
  c.moveTo(tx - bw * 0.9, top - r * 1.2);
  c.lineTo(tx, top - r * 1.95);
  c.lineTo(tx + bw * 0.9, top - r * 1.2);
  c.fill();
  c.fillStyle = "#000";
  c.beginPath();
  c.arc(tx, top, r + 1.5, 0, TAU);
  c.fill();
  c.strokeStyle = "rgb(167,139,250)";
  c.lineWidth = 2.2;
  c.beginPath();
  c.arc(tx, top, r, 0, TAU);
  c.stroke();
  d.glow(tx, top, r * 1.7, T.violet, 0.22);
  for (let i = 0; i < 12; i++) d.fill(tx + Math.sin((i / 12) * TAU) * r * 0.78 - 0.7, top - Math.cos((i / 12) * TAU) * r * 0.78 - 0.7, 1.5, 1.5, i % 3 ? T.violet : T.white, 1);
  const hand = (turn: number, len: number, color: RGB, lw: number) => {
    c.strokeStyle = `rgb(${color.join()})`;
    c.lineWidth = lw;
    c.beginPath();
    c.moveTo(tx, top);
    c.lineTo(tx + Math.sin(turn * TAU) * r * len, top - Math.cos(turn * TAU) * r * len);
    c.stroke();
  };
  hand((now.getHours() % 12) / 12 + now.getMinutes() / 720, 0.42, T.white, 1.8);
  hand(now.getMinutes() / 60 + now.getSeconds() / 3600, 0.64, T.lime, 1.4);
  d.glow(lx, ly, 9, T.lime, 0.9);
  d.fill(lx - 1.5, ly - 1.5, 3, 3, T.white, 1);
};

/* ---------- desk by night: the public example ---------- */
export const desk: Scene = (d, t, p) => {
  d.look(...sway(p, 0.45, 0.3), [0.5, 0.42]);
  d.floor(-42, T.grey, 105, 21);
  d.box([0, -22, 0], [150, 5, 62], T.grey);
  for (const x of [-68, 68]) for (const z of [-26, 26]) d.box([x, -33, z], [4, 18, 4], T.dim);
  const n = 1 + Math.floor((t * 0.7) % 9);
  for (let i = 0; i < n; i++) d.box([34 + chance(i) * 3, -18.5 + i * 2.6, 2], [34, 2, 26], i % 3 === 1 ? T.teal : T.white, { lit: 0.42 + 0.06 * (i % 4) });
  const fall = (t * 0.7) % 1;
  if (n < 9) d.box([35, -18.5 + n * 2.6 + (1 - ease(fall)) * 34, 2], [34, 1, 26], T.lime, { lit: 0.9 });
  // screen with a line that keeps being written
  d.box([-34, 10, -12], [70, 46, 3], T.dim);
  d.box([-34, -16, -12], [16, 7, 10], T.grey);
  for (let i = 0; i < 6; i++) {
    const done = ease((t * 0.6 + 6 - i) % 7);
    d.box([-62 + 28 * done * (0.6 + 0.4 * chance(i)), 25 - i * 6, -9.5], [56 * done * (0.6 + 0.4 * chance(i)), 2, 0.6], [T.violet, T.teal, T.blue, T.pink, T.white, T.orange][i], { lit: 0.95, edge: false });
  }
  // lamp
  d.drum([66, -18, -14], 8, 3, T.orange);
  d.box([66, 2, -14], [2, 38, 2], T.orange);
  d.box([57, 21, -14], [20, 2, 2], T.orange);
  d.drum([46, 16, -14], 11, 9, T.orange, "y", { r2: 4 });
  d.flush();
  const [x, y] = d.at([46, 11, -14]);
  d.glow(x, y, d.w * 0.16, T.orange, 0.42);
  d.drum([14, -15, 18], 5, 9, T.violet);
  d.flush();
  for (let i = 0; i < 5; i++) d.dot([14 + Math.sin(t + i) * 2, -8 + ((t * 5 + i * 5) % 25), 18], T.white, 0.6 - ((t * 5 + i * 5) % 25) / 50);
};
export const coin: Scene = (d, t, p) => {
  d.look(...sway(p, 0.2 + Math.sin(t * 0.7) * 0.5, 0.18));
  for (const [x, y, r, tone] of [[-34, -8, 16, T.teal], [36, 4, 13, T.blue], [0, 0, 27, T.violet]] as const) {
    d.drum([x, y + Math.sin(t + x) * 2, r - 20], r, 7, tone, "z", { n: 26 });
    d.drum([x, y + Math.sin(t + x) * 2, r - 16], r * 0.72, 1, tone, "z", { n: 26, lit: 0.55 });
    d.box([x, y + Math.sin(t + x) * 2, r - 14], [r * 0.2, r * 0.8, 2], T.white, { lit: 1 });
    d.box([x, y + Math.sin(t + x) * 2, r - 14], [r * 0.7, r * 0.2, 2], T.white, { lit: 1 });
  }
  d.flush();
};
export const purse: Scene = (d, t, p) => {
  d.look(...sway(p, -0.45, 0.3));
  d.box([0, -4, 0], [84, 46, 16], T.pink);
  d.box([0, 21, 0], [84, 5, 18], T.pink, { lit: 0.9 });
  d.box([34, -4, 5], [26, 14, 12], T.white, { lit: 0.7 });
  d.drum([30, -4, 12], 3, 2, T.lime, "z", { lit: 1 });
  for (let i = 0; i < 3; i++) {
    const k = ((t * 0.25 + i / 3) % 1);
    d.box([-22 + i * 20, 26 + 26 * Math.sin(k * Math.PI), -2], [15, 9, 2], [T.teal, T.orange, T.lime][i], { lit: 0.95 });
  }
  d.flush();
};
export const bell: Scene = (d, t, p) => {
  const ring = Math.sin(t * 9) * Math.max(0, 1 - ((t * 0.5) % 2) * 1.4) * 0.35;
  d.look(p.x * 0.4 + ring, 0.18 - p.y * 0.1);
  d.drum([0, 2, 0], 27, 30, T.orange, "y", { r2: 15 });
  d.drum([0, 21, 0], 15, 8, T.orange, "y", { r2: 7 });
  d.drum([0, -15, 0], 32, 5, T.orange);
  d.drum([ring * 30, -21, 0], 6, 7, T.white, "y", { lit: 0.9 });
  d.drum([0, 28, 0], 4, 6, T.white);
  d.flush();
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) if (Math.abs(ring) > 0.03) d.line([[s * (42 + i * 8), 14 - i * 2, 0], [s * (46 + i * 8), 2, 0], [s * (42 + i * 8), -10 + i * 2, 0]], T.orange, 0.8 - i * 0.2, 1.2);
};
export const clock: Scene = (d, t, p) => {
  d.look(-0.35 + p.x * 0.4, 0.15 - p.y * 0.15);
  dial(d, [0, 0, 0], 36, T.teal, (t * 0.5) % 12, (t * 6) % 60);
  d.flush();
};

/* ---------- the spending cap ---------- */
export const meter: Scene = (d, t, p) => {
  d.look(...sway(p, 0.42, 0.24), [0.5, 0.5], [170, 175]);
  d.floor(-72, T.teal, 100, 20);
  const k = Math.min(1, ((t * 0.16) % 1.5) / 1.02);
  const H = 104;
  d.box([0, -60, 0], [70, 12, 50], T.grey);
  d.box([0, 58, 0], [70, 8, 50], T.grey);
  for (const x of [-30, 30]) for (const z of [-20, 20]) d.box([x, 0, z], [4, 110, 4], T.dim);
  const fill = H * 0.76 * k;
  d.drum([0, -54 + fill / 2, 0], 21, Math.max(1, fill), T.blue, "y", { n: 24 });
  d.flush();
  const top = -54 + H * 0.76;
  const hit = k >= 1;
  for (let i = 0; i < 28; i++) d.dot([Math.cos((i / 28) * TAU) * 27, top, Math.sin((i / 28) * TAU) * 27], hit ? T.lime : T.pink, 1, 2);
  d.box([48, top, 0], [22, 5, 12], hit ? T.lime : T.pink, { lit: 1 });
  // coins drop in until the line is reached, then the lid is shut
  if (!hit) for (let i = 0; i < 3; i++) {
    const f = (t * 1.1 + i / 3) % 1;
    d.drum([Math.sin(i * 4) * 6, 86 - f * (86 + 54 - fill), 0], 7, 2.5, T.lime, "y", { lit: 1 });
  }
  d.box([hit ? 0 : 38, 66, 0], [44, 5, 36], hit ? T.lime : T.grey);
  for (let i = 0; i < 4; i++) d.box([-66, -52 + i * 15, 30], [22, 12, 18], [T.teal, T.violet, T.pink, T.orange][i], { lit: k > (i + 1) * 0.24 ? 0.9 : 0.25 });
  d.flush();
};

/* ---------- feature cards ---------- */
export const board: Scene = (d, t, p) => {
  d.look(...sway(p, -0.28, 0.12), [0.5, 0.44]);
  d.box([0, 40, 0], [146, 5, 6], T.white);
  for (let i = 0; i < 5; i++) {
    const x = -56 + i * 28;
    const s = Math.sin(t * 1.4 + i * 0.9) * 3 + p.x * 4;
    d.line([[x, 38, 0], [x + s, 20, 0]], T.white, 0.8);
    const on = Math.floor(t * 0.8) % 6 > i;
    d.box([x + s, 5, 0], [22, 30, 4], [T.lime, T.teal, T.violet, T.pink, T.orange][i], { lit: on ? 0.95 : 0.32 });
    d.box([x + s, 9, 3], [13, 2.4, 1], T.dim, { lit: 0.25, edge: false });
    d.box([x + s - 2, 4, 3], [9, 2.4, 1], T.dim, { lit: 0.25, edge: false });
  }
  d.box([0, -30, -10], [120, 3, 40], T.dim);
  d.flush();
};
export const scan: Scene = (d, t, p) => {
  d.look(...sway(p, 0.5, 0.42));
  const at = Math.sin(t * 0.8) * 58;
  for (let i = 0; i < 7; i++) for (let k = 0; k < 3; k++) {
    const x = -57 + i * 19;
    const near = Math.max(0, 1 - Math.abs(x - at) / 18);
    d.box([x, -14 + near * 5, -20 + k * 20], [15, 10 + 8 * chance(i * 3 + k), 15], chance(i + k * 9) > 0.7 ? T.pink : T.violet, { lit: 0.28 + near * 0.75 });
  }
  d.box([at, 30, 0], [6, 5, 74], T.white);
  for (const z of [-36, 36]) d.box([at, 6, z], [4, 44, 4], T.grey);
  d.flush();
  d.line([[at, 27, -34], [at, -18, -34], [at, -18, 34], [at, 27, 34]], T.lime, 1, 1.4);
};
export const eye: Scene = (d, t, p) => {
  d.look(p.x * 0.5, -p.y * 0.35);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU + t * 0.1;
    d.box([Math.cos(a) * 40, Math.sin(a) * 40, 0], [5, 5, 5], T.teal, { lit: 0.4 + 0.5 * Math.abs(Math.sin(a * 2 + t)) });
  }
  d.drum([0, 0, 0], 32, 6, T.teal, "z", { n: 30 });
  d.drum([0, 0, 5], 20, 5, T.violet, "z", { n: 26 });
  d.drum([p.x * 5, -p.y * 5, 10], 9, 3, T.dim, "z", { lit: 0.12 });
  d.box([p.x * 5 + 4, -p.y * 5 + 4, 13], [4, 4, 1], T.white, { lit: 1 });
  d.flush();
  const shut = Math.max(0, Math.sin(t * 0.6) - 0.965) * 28;
  if (shut > 0) for (const s of [1, -1]) d.box([0, s * (38 - shut * 20), 18], [74, 40 * shut, 2], T.teal, { lit: 0.5 });
  d.flush();
};
export const belt: Scene = (d, t, p) => {
  d.look(...sway(p, -0.42, 0.34));
  d.box([0, -18, 0], [170, 6, 30], T.grey);
  for (let i = -6; i < 7; i++) d.box([i * 14 + ((t * 14) % 14), -14.6, 0], [2, 1, 28], T.dim, { lit: 0.8, edge: false });
  d.box([0, 30, 0], [22, 14, 40], T.orange);
  for (const z of [-20, 20]) d.box([0, 4, z], [10, 44, 4], T.orange);
  for (let i = 0; i < 5; i++) {
    const k = (t * 0.1 + i / 5) % 1;
    const x = -92 + k * 184;
    const bad = i % 5 === 2;
    const past = x > 4;
    const drop = bad && past ? Math.min(60, (x - 4) ** 2 * 0.05) : 0;
    d.box([x, -4 - drop, bad && past ? Math.min(40, x) : 0], [20, 20, 5], past ? (bad ? T.pink : T.lime) : T.white, { lit: past ? 0.95 : 0.5 });
  }
  d.flush();
  d.line([[0, 22, 0], [0, -12, 0]], T.lime, 1, 1.6);
};
export const book: Scene = (d, t, p) => {
  d.look(...sway(p, 0.35, 0.7));
  d.box([-34, -10, 0], [66, 6, 78], T.violet, { lit: 0.45 });
  d.box([34, -10, 0], [66, 6, 78], T.violet, { lit: 0.55 });
  d.box([-33, -6, 0], [60, 3, 72], T.white, { lit: 0.42 });
  d.box([33, -6, 0], [60, 3, 72], T.white, { lit: 0.5 });
  const n = (t * 1.2) % 15;
  for (let i = 0; i < 14; i++) if (i < n) {
    const [side, row] = [i < 7 ? -33 : 33, i % 7];
    d.box([side - 4 + 4 * chance(i), -4, -28 + row * 9.5], [44 * Math.min(1, n - i) * (0.7 + 0.3 * chance(i)), 0.8, 2.6], i === Math.floor(n) ? T.lime : [T.violet, T.pink, T.teal][i % 3], { lit: 1, edge: false });
  }
  d.flush();
};
export const post: Scene = (d, t, p) => {
  d.look(...sway(p, -0.55, 0.22));
  d.box([0, -34, 0], [6, 40, 6], T.grey);
  d.box([0, 2, 0], [44, 32, 70], T.pink);
  d.drum([0, 18, 0], 22, 70, T.pink, "z", { n: 24 });
  d.box([0, 8, 36], [30, 4, 1], T.dim, { lit: 0.1 });
  const up = ease(Math.sin(t * 0.9) * 2);
  d.box([24, 16 + up * 12, -12], [2, 24, 3], T.lime, { lit: 1 });
  d.box([24, 25 + up * 12, -5], [2, 8, 12], T.lime, { lit: 1 });
  const k = (t * 0.28) % 1;
  d.box([0, 9 + Math.sin(k * Math.PI) * 10, 92 - ease(k * 1.3) * 60], [28, 18, 2], T.white, { lit: 0.95 });
  d.flush();
};
export const links: Scene = (d, t, p) => {
  d.look(...sway(p, -0.3, 0.3));
  const n = 6;
  for (let i = 0; i < n; i++) {
    const [x, y] = [-68 + i * 27, Math.sin(i * 1.1 + t * 0.8) * 7];
    const lit = Math.floor(t * 1.5) % (n + 2) === i;
    d.box([x, y, 0], [18, 18, 18], i % 2 ? T.teal : T.blue, { lit: lit ? 1.05 : undefined });
    if (i < n - 1) d.box([x + 13.5, (y + Math.sin((i + 1) * 1.1 + t * 0.8) * 7) / 2, 0], [9, 3, 3], T.white, { lit: 0.8 });
    if (lit) d.box([x, y + 24, 0], [24, 8, 2], T.lime, { lit: 1 });
  }
  d.flush();
};
export const tube: Scene = (d, t, p) => {
  d.look(...sway(p, 0.5, 0.26));
  const k = (t * 0.2) % 1;
  const used = 24;
  d.drum([0, 0, 0], 17, 122, T.dim, "x", { alpha: 0.6, n: 16 });
  d.box([-68, 0, 0], [14, 42, 42], T.white);
  d.box([68, 0, 0], [14, 42, 42], T.white);
  const held = k < 0.4 ? ease(k / 0.35) * 118 : k < 0.6 ? 118 : 118 - ease((k - 0.6) / 0.25) * (118 - used);
  d.flush();
  d.drum([-60 + held / 2, 0, 0], 13, Math.max(1, held), k > 0.6 ? T.lime : T.violet, "x", { n: 16 });
  d.box([-60 + used, 25, 0], [2, 12, 8], T.lime, { lit: 1 });
  d.box([0, -28, 0], [104, 4, 20], T.grey);
  d.flush();
};
export const pages: Scene = (d, t, p) => {
  d.look(...sway(p, -0.4, 0.2));
  const k = (t * 0.35) % 1;
  d.box([0, -4, -4], [74, 66, 5], T.blue, { lit: 0.35 });
  d.box([0, 27, -1], [74, 10, 6], T.blue, { lit: 0.95 });
  for (const x of [-22, 22]) d.box([x, 34, 0], [4, 12, 8], T.white);
  for (let i = 0; i < 28; i++) {
    const today = i === 9 + (Math.floor(t * 0.35) % 9);
    d.box([-28 + (i % 7) * 9.4, 14 - Math.floor(i / 7) * 11, 0], [6.4, 7, 1.4], today ? T.lime : i < 9 + (Math.floor(t * 0.35) % 9) ? T.blue : T.grey, { lit: today ? 1 : 0.55, edge: false });
  }
  d.flush();
  const a = k * 1.5;
  if (k < 0.8) d.face([[-36, 22, 4], [36, 22, 4], [36, 22 - Math.cos(a) * 56, 4 + Math.sin(a) * 56], [-36, 22 - Math.cos(a) * 56, 4 + Math.sin(a) * 56]], T.white, { both: true, alpha: 0.12 + 0.2 * (1 - k), lit: 0.7 });
  d.flush();
};

/* ---------- how a night runs: chain on the right, reader on the left ---------- */
export const press: Scene = (d, t, p) => {
  const wide = d.w > d.h * 1.4;
  d.look(p.x * 0.1, 0.16 - p.y * 0.05, [0.5, 0.5], wide ? [330, 130] : [190, 130]);
  const step = Math.floor((t / 3.2) % 4);
  const f = (t / 3.2) % 1;
  // blocks of the chain
  for (let i = 0; i < 9; i++) {
    const x = 136 - (i % 3) * 21;
    d.box([x, -34 + Math.floor(i / 3) * 21, -8], [18, 18, 18], T.teal, { lit: step === 1 && Math.floor(f * 9) === i ? 1.1 : undefined });
  }
  // press
  d.box([0, -34, 0], [104, 26, 44], T.blue);
  for (const x of [-46, 46]) d.box([x, 8, 0], [10, 74, 40], T.blue);
  d.box([0, 47, 0], [104, 10, 44], T.blue);
  const spin = t * (step === 2 ? 2.4 : 0.5);
  d.drum([0, 22, 0], 17, 80, T.violet, "x", { n: 12, turn: spin });
  d.drum([0, -7, 0], 11, 80, T.white, "x", { n: 12, turn: -spin * 1.5 });
  d.flush();
  for (let i = 0; i < 4; i++) d.box([-30 + i * 20, 47, 23], [12, 4, 1], i <= step ? T.lime : T.dim, { lit: i <= step ? 1 : 0.4 });
  // facts travel in, a page travels out
  for (let i = 0; i < 6; i++) {
    const k = (t * 0.3 + i / 6) % 1;
    d.box([90 - k * 44, -10 + Math.sin(k * Math.PI) * 16, 12], [5, 5, 5], step === 0 ? T.dim : T.teal, { lit: step === 0 ? 0.3 : 1 });
  }
  const out = step === 3 ? ease(f * 1.4) : step === 0 ? 1 : 0;
  if (out > 0) paper(d, [-50 - out * 40, -14, 28], 30, 40, T.white, 6, 0.8);
  // bedside: a small table, a phone, a lamp that is off until the page is there
  d.box([-128, -28, 0], [58, 5, 40], T.pink);
  for (const x of [-152, -104]) d.box([x, -39, 0], [4, 18, 30], T.pink);
  d.box([-140, -8, 0], [18, 34, 3], T.pink, { lit: 0.55 });
  d.box([-140, -8, 2], [14, 28, 1], step === 3 && f > 0.6 ? T.lime : T.dim, { lit: step === 3 && f > 0.6 ? 1 : 0.3 });
  d.drum([-116, -12, 0], 3, 26, T.orange);
  d.drum([-116, 6, 0], 13, 15, T.orange, "y", { r2: 7, lit: step === 3 ? 1 : 0.35 });
  d.flush();
  for (let x = -100; x < 84; x += 5) if (Math.abs(x) > 54) d.dot([x, -46, 20], T.grey, 0.8);
};
export const watcher: Scene = (d, t, p) => {
  d.look(...sway(p, -0.35, 0.16), [0.5, 0.52], [150, 130]);
  d.floor(-52, T.teal, 100, 20);
  for (let i = 0; i < 15; i++) {
    const v = 14 + 26 * chance(i) + 14 * Math.sin(i * 0.8 + t * 0.7);
    d.box([-70 + i * 10, -50 + v / 2, -10], [7, v, 7], i === Math.floor(t * 2) % 15 ? T.lime : T.teal);
  }
  for (let i = 0; i < 24; i++) d.dot([-70 + i * 6, 16 + 14 * Math.sin(i * 0.42 + t * 0.7) + 5 * Math.sin(i * 1.3), 8], T.white, 1, 1.8);
  d.flush();
};
export const steps: Scene = (d, t, p) => {
  d.look(...sway(p, 0.45, 0.36));
  d.box([0, -22, 0], [120, 4, 60], T.dim);
  for (let i = 0; i < 7; i++) {
    const k = (t * 0.55 + i * 0.5) % 3.5;
    d.box([-50 + i * 17, -18 + (k < 0.4 ? 3 : 0), (i % 2 ? 9 : -9)], [10, 3, 15], k < 0.4 ? T.lime : T.pink, { lit: k < 0.4 ? 1.1 : 0.65 });
  }
  d.drum([56, 0, 0], 3, 40, T.violet);
  d.box([44, 14, 0], [24, 14, 2], T.violet, { lit: 0.8 });
  d.flush();
};
export const digest: Scene = (d, t, p) => {
  d.look(...sway(p, -0.4, 0.24));
  for (let i = 0; i < 4; i++) {
    const s = Math.sin(t * 0.9 + i) * 2;
    d.box([-46 + i * 12, 22 - i * 15 + s, -18 + i * 10], [62, 13, 3], T.orange, { lit: 0.3 + i * 0.16 });
    d.drum([-70 + i * 12, 22 - i * 15 + s, -15 + i * 10], 3.4, 2, T.white, "z", { lit: 0.9 });
  }
  paper(d, [48, -4, 10], 40, 56, T.white, 5, 0.6);
  d.flush();
};
export const builders: Scene = (d, t, p) => {
  d.look(...sway(p, 0.55, 0.18), [0.5, 0.52], [150, 175]);
  d.floor(-76, T.grey, 90, 18);
  const lit = 7;
  for (let i = 0; i < 10; i++) {
    const y = -68 + i * 13.4;
    if (i < lit) {
      d.box([-14, y, 0], [48, 12, 40], T.blue);
      for (const x of [-28, -14, 0]) d.box([x, y, 20.6], [7, 6, 0.6], chance(i * 5 + x + Math.floor(t * 0.4)) > 0.35 ? T.orange : T.dim, { lit: 1, edge: false });
    } else for (const x of [-37, 9]) for (const z of [-19, 19]) d.box([x, y, z], [2.6, 13, 2.6], T.teal, { lit: 0.55 });
  }
  // crane
  d.box([46, -8, -6], [6, 138, 6], T.orange, { lit: 0.6 });
  d.box([14, 62, -6], [104, 5, 5], T.orange);
  const x = -14 + Math.sin(t * 0.4) * 22;
  const y = 40 - (Math.sin(t * 0.8) + 1) * 6;
  d.flush();
  d.line([[x, 60, -6], [x, y, -6]], T.white, 0.9);
  d.box([x, y - 4, -6], [24, 8, 18], T.lime, { lit: 0.95 });
  d.flush();
};
export const lens: Scene = (d, t, p) => {
  d.look(...sway(p, 0.3, 0.14));
  for (let i = 0; i < 4; i++) d.box([6 - i * 3, 24 - i * 16, -8], [84 - i * 14, 7, 5], T.teal, { lit: 0.6 });
  const [x, y] = [-22 + Math.sin(t * 0.6) * 30, 8 + Math.sin(t * 0.9) * 16];
  d.flush();
  d.drum([x, y, 16], 19, 4, T.lime, "z", { n: 24 });
  d.drum([x, y, 19], 15, 1, T.dim, "z", { n: 24, lit: 0.2 });
  d.face([[x + 11, y - 16, 16], [x + 16, y - 11, 16], [x + 36, y - 31, 16], [x + 31, y - 36, 16]], T.lime, { both: true });
  d.box([x, y + 2, 21], [16, 4, 1], T.white, { lit: 1 });
  d.flush();
};

/* ---------- morning ---------- */
export const sunrise: Scene = (d, t, p) => {
  const { w, h } = d;
  const [cx, cy] = [w / 2 + p.x * 3, h * 0.98 + p.y * 2];
  const R = Math.min(w * 0.47, h * 0.92);
  for (let ring = 0; ring < 9; ring++) {
    const r = R + ring * 3.2;
    const n = Math.floor(r * 1.5);
    for (let i = 0; i <= n; i++) {
      const a = Math.PI + (i / n) * Math.PI;
      const [x, y] = [cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.94];
      if (Math.floor((a * 22) / Math.PI + ring * 0.35) % 6 === 0) continue;
      const near = Math.max(0, 1 - Math.hypot(x - w * (0.5 + p.x / 2), y - h * (0.5 + p.y / 2)) / 34) * p.on;
      const k = (0.2 + 0.4 * chance(i + ring * 900) + 0.28 * Math.sin(a * 5 - t * 0.9 + ring * 0.4)) * (1 - ring / 11) + near * 0.8;
      if (k > 0.1) d.fill(x, y, 1.4, 1.4, near > 0.12 ? T.lime : T.teal, k);
    }
  }
  for (let i = 0; i < 34; i++) {
    const a = Math.PI + chance(i) * Math.PI;
    const r = R + 30 + ((t * 5 + chance(i + 50) * 60) % 60);
    d.fill(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.94, 1, 1, T.teal, 0.7 * (1 - (r - R - 30) / 60));
  }
};
export const horizon: Scene = (d, t, p) => {
  const { w, h } = d;
  const sun = w * (0.36 + p.x * 0.2 * p.on);
  d.glow(sun, h * 0.46, h * 0.62, T.orange, 0.5);
  for (let row = 0; row < 14; row++) {
    const y = h * 0.46 + row ** 1.55 * 1.05;
    for (let x = 0; x < w; x += 2 + (row >> 2)) {
      const dx = (x - sun) / (18 + row * 5);
      const k = Math.exp(-dx * dx) * (0.75 + 0.25 * Math.sin(x * 0.7 + t * 2 + row)) + 0.09;
      d.fill(x, y, 1, 1, k > 0.75 ? T.white : k > 0.14 ? T.orange : T.violet, Math.min(1, k + 0.15));
    }
  }
  for (let l = 0; l < 3; l++) for (let x = 0; x < w; x += 2) d.fill(x, h * (0.1 + l * 0.12) + Math.sin(x * 0.03 + l * 2 + t * 0.2) * 3, 1, 1, l === 1 ? T.blue : T.violet, 0.35);
};
/** The soft band of dots behind a section title. */
export const mist = (tone: RGB): Scene => (d, t) => {
  const { w, h } = d;
  for (let i = 0; i < w * h * 0.09; i++) {
    const [x, y] = [Math.floor(chance(i) * w), Math.floor(chance(i + 0.5) * h)];
    const k = (1 - Math.abs(y / h - 0.5) * 2) * (1 - Math.abs(x / w - 0.5) * 1.9) * (0.4 + 0.3 * Math.sin(t * 0.8 + i));
    if (k > 0.05) d.fill(x, y, 1, 1, tone, k * 0.8);
  }
};
export const SCENES = { city, desk, coin, purse, bell, clock, meter, board, scan, eye, belt, book, post, links, tube, pages, press, watcher, steps, digest, builders, lens, sunrise, horizon, mistViolet: mist(T.violet), mistOrange: mist(T.orange), mistBlue: mist(T.blue), mistPink: mist(T.pink), mistTeal: mist(T.teal) };
export type SceneName = keyof typeof SCENES;
