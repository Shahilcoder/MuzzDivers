import { Rng, fit, hex, clamp, ease, TAU, WHITE } from "../../core/index.js";

export const meta = {
  name: "Bug death",
  desc: "Top-down bug pop: a pale flash, gobs of ichor fly out and brake into splats, chitin bits spin off, then the mess shrinks and dithers away.",
  tags: ["death", "splat", "goo", "bug", "one-shot", "top-down"],
  size: [48, 48],
  origin: [24, 24],
  duration: 0.45,
  loop: false,
  fps: 20,
  bg: "ground",
  options: { palette: ["#3a1a12", "#7e2a1c", "#b4432a", "#e0705a", "#f2b48a"], seed: 5 },
};

export function create(o) {
  const C = fit(o.palette, 5), R = new Rng(o.seed);
  // gobs: radial, varied, braking hard (top-down, no gravity)
  const gobs = Array.from({ length: 11 }, (_, i) => {
    const a = (i / 11) * TAU + R.range(-0.25, 0.25), sp = R.range(110, 200);
    return { x: 0, y: 0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.8, r: R.range(1.2, 2.8), life: R.range(0.36, 0.45) };
  });
  const drops = Array.from({ length: 10 }, () => {
    const a = R.range(0, TAU), sp = R.range(130, 200);
    return { x: 0, y: 0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.8, life: R.range(0.15, 0.3), c: R.pick([C[2], C[3], C[4]]) };
  });
  const bits = Array.from({ length: 5 }, () => {
    const a = R.range(0, TAU), sp = R.range(60, 110);
    return { x: 0, y: 0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, a: R.range(0, TAU), va: R.range(-20, 20), life: R.range(0.3, 0.4) };
  });
  // central puddle: lumpy blob outline
  const lumps = Array.from({ length: 7 }, (_, i) => ({ a: (i / 7) * TAU + R.range(-0.3, 0.3), d: R.range(2, 5), r: R.range(2.5, 4) }));
  let t = 0;
  const step = (q, dt, drag) => { const k = Math.exp(-drag * dt); q.vx *= k; q.vy *= k; q.x += q.vx * dt; q.y += q.vy * dt; };
  return {
    update(dt) {
      t += dt;
      for (const g of gobs) step(g, dt, 10);
      for (const d of drops) step(d, dt, 9);
      for (const b of bits) { step(b, dt, 6); b.a += b.va * dt; }
    },
    draw(p) {
      const D = meta.duration, end = clamp(1 - (t - (D - 0.17)) / 0.15); // shrink + dither out at the end
      if (t >= D) return;
      // puddle
      const pg = ease.outQuart(clamp(t / 0.12));
      for (const l of lumps) {
        const r = l.r * pg * (0.4 + 0.6 * end);
        if (r < 0.5) continue;
        const x = Math.cos(l.a) * l.d * pg, y = Math.sin(l.a) * l.d * pg * 0.8;
        p.circle(x, y, r + 1, C[0], end);
      }
      for (const l of lumps) {
        const r = l.r * pg * (0.4 + 0.6 * end) - 0.5;
        if (r < 0.5) continue;
        p.circle(Math.cos(l.a) * l.d * pg, Math.sin(l.a) * l.d * pg * 0.8, r, C[1], end);
      }
      // wet sheen on the puddle, top-left
      if (pg * end > 0.4) { p.circle(-2, -2, 2.2 * pg * end, C[2], end); p.px(-3, -3, C[3]); }
      // gobs: dark rim, body, top-left highlight
      for (const g of gobs) {
        const k = clamp(1 - t / g.life);
        if (k <= 0) continue;
        const r = g.r * (0.5 + 0.5 * k);
        p.circle(g.x, g.y, r + 0.8, C[0]);
        p.circle(g.x, g.y, r, C[2]);
        if (r > 1.4) p.px(g.x - r * 0.4, g.y - r * 0.4, C[4]);
        // smear back toward the center while it's flying fast
        const sp = Math.hypot(g.vx, g.vy);
        if (sp > 40) p.line(g.x, g.y, g.x - g.vx * 0.03, g.y - g.vy * 0.03, C[1]);
      }
      for (const d of drops) {
        if (t > d.life) continue;
        p.px(d.x, d.y, d.c);
      }
      for (const b of bits) {
        if (t > b.life) continue;
        const c = Math.cos(b.a) * 1.5, s = Math.sin(b.a) * 1.5;
        p.line(b.x - c, b.y - s, b.x + c, b.y + s, C[0]);
      }
      // the pop: pale flash, then a ring snapping out
      if (t < 0.04) { p.circle(0, 0, 6, C[4]); p.circle(0, 0, 4, WHITE); }
      else if (t < 0.14) { const u = (t - 0.04) / 0.1; p.ring(0, 0, 6 + u * 9, 1.5 * (1 - u) + 0.6, C[3], 1 - u * 0.5); }
      if (t < 0.12) p.glow(0, 0, 12, C[3], 0.35 * (1 - t / 0.12));
    },
  };
}
