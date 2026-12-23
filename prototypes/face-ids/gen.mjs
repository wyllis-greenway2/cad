// random tools shared by fuzz.mjs and diag.mjs
import * as H from "./harness.mjs";
let seed = 1;
export const reseed = (s) => { seed = s; };
export const current = () => seed;
export const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const rr = (a, b) => +(a + (b - a) * rnd()).toFixed(3);
const pick = (a) => a[Math.floor(rnd() * a.length)];

export function tool(k) {
  const id = "t" + k, mode = rnd() < 0.65 ? "cut" : "fuse", kind = pick(["box", "box", "cyl", "cyl", "hcyl", "flushbox"]);
  if (kind === "box") return { kind, id, mode, x: rr(2, 60), y: rr(-5, 25), w: rr(4, 30), d: rr(4, 30), z: mode === "cut" ? rr(2, 8) : rr(5, 9), h: rr(3, 12) };
  if (kind === "flushbox") return { kind: "box", id, mode, x: rr(2, 60), y: 0, w: rr(4, 30), d: pick([40, 20]), z: mode === "cut" ? 5 : 10, h: 5 };
  if (kind === "cyl") return { kind, id, mode, x: rr(5, 75), y: rr(0, 40), r: rr(2, 9), z: mode === "cut" ? pick([-1, 4, 6]) : pick([10, 5]), h: pick([12, 6, 5]) };
  return { kind, id, mode: "cut", y: rr(5, 35), z: rr(3, 9), r: rr(1.5, 4), x: rr(-5, 30), len: rr(20, 70) };
}
export function step(t, nudge = 0) {
  const n = nudge ? () => nudge * (rnd2() - 0.5) : () => 0;
  if (t.kind === "box") return H.box(t.id, t.x + n(), t.y + n(), t.x + t.w + n(), t.y + t.d + n(), t.z, t.h, t.mode);
  if (t.kind === "cyl") return H.cyl(t.id, [t.x + n(), t.y + n()], t.r + n() / 2, t.z, t.h, t.mode);
  return H.cyl(t.id, [t.y + n(), t.z + n()], t.r + n() / 2, t.x, t.len, "cut", "s1", "YZ");
}
let seed2 = 7;
const rnd2 = () => ((seed2 = (seed2 * 16807) % 2147483647) / 2147483647);

export const base = H.box("s1", 0, 0, 120, 40, 0, 10);
export const makeTools = () => Array.from({ length: 2 + Math.floor(rnd() * 6) }, (_, k) => tool(k));
