import { Rng, fit, hex, clamp, ease, TAU, WHITE } from "../../core/index.js";

export const meta = {
  name: "Explosion",
  desc: "Top-down blast: white flash and shock ring, fire puffs swell and cool white to yellow, orange, red, then turn to dark smoke that thins away; sparks and chunks fly out.",
  tags: ["explosion", "fire", "smoke", "one-shot", "top-down"],
  size: [64, 64],
  origin: [32, 32],
  duration: 0.55,
  loop: false,
  fps: 20,
  bg: "ground",
  options: { palette: ["#4a1712", "#c9281f", "#f2561d", "#ff8a2a", "#ffc23d", "#ffe26b", "#fff3a6", "#ffffff"], smoke: ["#1f1614", "#3a2c28", "#5a4a42", "#7a6a5e"], seed: 3 },
};

export function create(o) {
  const C = fit(o.palette, 8), S = fit(o.smoke, 4), R = new Rng(o.seed);
  const puffs = Array.from({ length: 11 }, (_, i) => {
    const a = (i / 11) * TAU + R.range(-0.3, 0.3), d = i === 0 ? 0 : R.range(3, 9);
    const sp = R.range(18, 40);
    return { x: Math.cos(a) * d, y: Math.sin(a) * d, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 6, r0: R.range(4, 7), r1: R.range(8, 12), heat: R.range(0.38, 0.52), life: R.range(0.42, 0.53), delay: i < 4 ? 0 : R.range(0, 0.06) };
  });
  const sparks = Array.from({ length: 12 }, () => {
    const a = R.range(0, TAU), sp = R.range(140, 225);
    return { x: 0, y: 0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: R.range(0.18, 0.32) };
  });
  const chunks = Array.from({ length: 5 }, () => {
    const a = R.range(0, TAU), sp = R.range(90, 150);
    return { x: 0, y: 0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: R.range(0.3, 0.45) };
  });
  let t = 0;
  const step = (q, dt, drag) => { const k = Math.exp(-drag * dt); q.vx *= k; q.vy *= k; q.x += q.vx * dt; q.y += q.vy * dt; };
  // heat 1 = white-hot .. 0 = burnt out
  const fire = (h) => C[clamp(Math.floor(h * 8), 0, 7)];
  return {
    update(dt) {
      t += dt;
      for (const q of puffs) if (t > q.delay) step(q, dt, 4);
      for (const s of sparks) step(s, dt, 7);
      for (const c of chunks) step(c, dt, 6);
    },
    draw(p) {
      if (t >= meta.duration) return;
      // smoke first (under the fire): puffs past their heat turn to soft dark discs that swell and thin
      for (const q of puffs) {
        const age = (t - q.delay) / q.life;
        if (age <= 0 || age >= 1) continue;
        const fireEnd = q.heat;
        if (age > fireEnd * 0.75) {
          const u = clamp((age - fireEnd * 0.75) / (1 - fireEnd * 0.75)), r = q.r1 * (0.9 + 0.2 * u) * (1 - ease.inCubic(u)), a = 1;
          if (r < 0.6) continue;
          p.circle(q.x + 0.5, q.y + 0.5, r, S[1], a);
          p.circle(q.x - 0.5, q.y - 0.5, r * 0.72, S[2], a);
          p.circle(q.x - 1.5, q.y - 1.5, r * 0.32, S[3], a);
        }
      }
      for (const c of chunks) {
        if (t > c.life) continue;
        p.rect(c.x - 1, c.y - 1, 2, 2, S[0]);
        p.px(c.x - 1, c.y - 1, t < 0.15 ? C[4] : S[2]);
      }
      // fire puffs: hard heat steps, lit top-left, darker rim bottom-right
      for (const q of puffs) {
        const age = (t - q.delay) / q.life;
        if (age <= 0 || age >= q.heat * 1.15) continue;
        const u = age / (q.heat * 1.15), h = 1 - u, r = q.r0 + (q.r1 - q.r0) * ease.outQuart(clamp(age * 4)) * (1 - u * 0.5);
        p.circle(q.x + 0.5, q.y + 0.5, r, fire(h * 0.75));
        p.circle(q.x - 0.5, q.y - 0.5, r * 0.75, fire(h * 0.95));
        if (h > 0.45) p.circle(q.x - 1, q.y - 1, r * 0.4, fire(h * 1.1));
      }
      for (const s of sparks) {
        if (t > s.life) continue;
        const k = 1 - t / s.life;
        p.line(s.x, s.y, s.x - s.vx * 0.025, s.y - s.vy * 0.025, (u) => (u < 0.3 ? (k > 0.5 ? WHITE : C[6]) : u < 0.7 ? C[5] : C[3]));
      }
      // flash + shock ring
      if (t < 0.04) { p.circle(0, 0, 13, C[5]); p.circle(0, 0, 10, WHITE); }
      if (t > 0.03 && t < 0.18) { const u = (t - 0.03) / 0.15; p.ring(0, 0, 12 + ease.outQuad(u) * 13, 1.6 * (1 - u) + 0.5, C[6], 1 - u); }
      const g = clamp(1 - t / 0.25);
      if (g > 0) p.glow(0, 0, 22, C[4], 0.35 * g * g);
    },
  };
}
