import { Rng, fit, clamp, ease, TAU, WHITE } from "../../core/index.js";

export const meta = {
  name: "Pickup sparkle",
  desc: "A quick collect pop: a white flash, a four-point star that snaps out and shrinks, a thin ring, and tiny twinkles thrown out that wink away.",
  tags: ["pickup", "collect", "sparkle", "one-shot", "top-down"],
  size: [32, 32],
  origin: [16, 16],
  duration: 0.35,
  loop: false,
  fps: 20,
  bg: "ground",
  options: { palette: ["#ffb52e", "#fde047", "#fff3a0", "#ffffff"], seed: 2 },
};

export function create(o) {
  const C = fit(o.palette, 4), R = new Rng(o.seed);
  const tw = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * TAU + 0.5 + R.range(-0.3, 0.3), sp = R.range(85, 110);
    return { x: 0, y: 0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: R.range(0.3, 0.345), big: i % 2 === 0 };
  });
  let t = 0;
  // a 4-point star: arms of length L, white at the root cooling outward
  const star = (p, L, diag) => {
    for (let d = 1; d <= L; d++) {
      const c = d < L * 0.4 ? WHITE : d < L * 0.75 ? C[2] : C[1];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) p.px(dx * d, dy * d, c);
    }
    for (let d = 1; d <= diag; d++) for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) p.px(dx * d, dy * d, d === 1 ? C[2] : C[0]);
    if (L >= 3) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) p.px(dx * (L + 1), dy * (L + 1), C[0]);
    p.px(0, 0, WHITE);
  };
  return {
    update(dt) {
      t += dt;
      for (const s of tw) { const k = Math.exp(-8 * dt); s.vx *= k; s.vy *= k; s.x += s.vx * dt; s.y += s.vy * dt; }
    },
    draw(p) {
      if (t >= meta.duration) return;
      // ring
      if (t > 0.02 && t < 0.2) { const u = (t - 0.02) / 0.18; p.ring(0, 0, 4 + ease.outQuad(u) * 7, 1.2 * (1 - u) + 0.5, u < 0.4 ? C[1] : C[0], 1 - u * 0.5); }
      // twinkles
      for (const s of tw) {
        const k = 1 - t / s.life;
        if (k <= 0) continue;
        if (s.big && k > 0.3) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) p.px(s.x + dx, s.y + dy, k > 0.6 ? C[1] : C[0]);
        p.px(s.x, s.y, k > 0.5 ? WHITE : C[1]);
      }
      // flash then the star
      if (t < 0.05) { star(p, 11, 0); p.circle(0, 0, 5, C[0]); p.circle(0, 0, 4, C[1]); p.circle(0, 0, 3, WHITE); }
      else {
        const u = clamp((t - 0.05) / 0.28), L = Math.round(10 * (1 - ease.inQuad(u)));
        if (L >= 1) star(p, L, L > 5 ? 2 : L > 2 ? 1 : 0);
      }
      const g = clamp(1 - t / 0.2);
      if (g > 0) p.glow(0, 0, 10, C[1], 0.2 * g);
    },
  };
}
