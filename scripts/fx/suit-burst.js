import { Rng, fit, clamp, ease, TAU, WHITE } from "../../core/index.js";

export const meta = {
  name: "Suit burst",
  desc: "Power-armor suit-up: a white chest flash and star, a dark-rimmed cyan shockwave snapping outward, an echo ring, and sparks that cool white to cyan and wink out.",
  tags: ["power-up", "shockwave", "energy", "sci-fi", "one-shot", "top-down"],
  size: [48, 48],
  origin: [24, 24],
  duration: 0.45,
  loop: false,
  fps: 20,
  bg: "ground",
  options: { palette: ["#0e4a6b", "#1fb8d4", "#38bdf8", "#8ff6ff", "#ffffff"], seed: 4 },
};

export function create(o) {
  const C = fit(o.palette, 5), R = new Rng(o.seed);
  const sparks = Array.from({ length: 14 }, (_, i) => {
    const a = (i / 14) * TAU + R.range(-0.2, 0.2), sp = R.range(140, 180);
    return { x: Math.cos(a) * 3, y: Math.sin(a) * 3, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: R.range(0.24, 0.32) };
  });
  const tw = Array.from({ length: 5 }, (_, i) => {
    const a = (i / 5) * TAU + 0.4 + R.range(-0.3, 0.3), d = R.range(9, 15);
    return { x: Math.cos(a) * d, y: Math.sin(a) * d, t0: R.range(0.1, 0.2), life: R.range(0.14, 0.2) };
  });
  let t = 0;
  const star = (p, L) => {
    for (let d = 1; d <= L; d++) {
      const c = d < L * 0.45 ? WHITE : d < L * 0.8 ? C[3] : C[1];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) p.px(dx * d, dy * d, c);
    }
    p.px(0, 0, WHITE);
  };
  // ring with a dark rim outside so it reads over a bright orange floor
  const wave = (p, r, w, c, a) => { p.ring(0, 0, r + w * 0.5 + 0.6, 1, C[0], a); p.ring(0, 0, r, w, c, a); };
  return {
    update(dt) {
      t += dt;
      for (const s of sparks) { const k = Math.exp(-8 * dt); s.vx *= k; s.vy *= k; s.x += s.vx * dt; s.y += s.vy * dt; }
    },
    draw(p) {
      if (t >= meta.duration) return;
      // echo ring, trailing the main one
      if (t > 0.08 && t < 0.36) {
        const u = (t - 0.08) / 0.28;
        p.ring(0, 0, 3 + ease.outQuart(u) * 7, 1.2 * (1 - u) + 0.5, u < 0.5 ? C[2] : C[1], 1 - u * 0.6);
      }
      // main shockwave
      if (t > 0.02 && t < 0.42) {
        const u = (t - 0.02) / 0.4, r = 5 + ease.outQuart(u) * 10, w = 3 * (1 - u) + 0.8;
        wave(p, r, w, u < 0.25 ? WHITE : u < 0.55 ? C[3] : C[2], 1 - ease.inQuad(u) * 0.8);
        if (u < 0.5) p.ring(0, 0, r - w * 0.4, 0.8, C[3]);
      }
      // sparks: white head, cyan tail, dark tip on the tail end
      for (const s of sparks) {
        if (t > s.life) continue;
        const k = 1 - t / s.life;
        p.line(s.x, s.y, s.x - s.vx * 0.035, s.y - s.vy * 0.035, (q) => (q < 0.35 ? (k > 0.4 ? WHITE : C[3]) : q < 0.8 ? C[2] : C[0]));
        if (k < 0.5) p.px(s.x, s.y, C[0]);
      }
      // twinkles that pop in late
      for (const s of tw) {
        const k = (t - s.t0) / s.life;
        if (k < 0 || k > 1) continue;
        if (k < 0.5) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) p.px(s.x + dx, s.y + dy, C[2]);
        p.px(s.x, s.y, k < 0.6 ? WHITE : C[3]);
      }
      // hero flash, then the star shrinking
      if (t < 0.05) { star(p, 14); p.circle(0, 0, 8, C[0]); p.circle(0, 0, 7, C[2]); p.circle(0, 0, 6, C[3]); p.circle(0, 0, 4.5, WHITE); }
      else {
        const u = clamp((t - 0.05) / 0.22), L = Math.round(10 * (1 - ease.inQuad(u)));
        if (L >= 1) { star(p, L); if (L > 4) { p.circle(0, 0, 2, C[3]); p.px(0, 0, WHITE); } }
      }
      const g = clamp(1 - t / 0.22);
      if (g > 0) p.glow(0, 0, 14, C[2], 0.22 * g);
    },
  };
}
