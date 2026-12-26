// Made-up flat parts whose true shape is known. Millimetres, y up. A loop is {circle:{c,r}} or {prims:[{p,q} | {c,r,a0,sweep}]}.
const TAU = 2 * Math.PI;

export function random(seed) { // mulberry32: the same seed makes the same part
  let a = seed >>> 0;
  const next = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  next.between = (lo, hi) => lo + (hi - lo) * next();
  next.int = (lo, hi) => Math.floor(next.between(lo, hi + 1));
  return next;
}

const hole = (x, y, r) => ({ circle: { c: [x, y], r } });

/** A polygon with each corner rounded by its own radius (0: sharp). Works for inward corners too. */
function rounded(points, radii) {
  const n = points.length;
  const cut = points.map((v, i) => {
    const r = Array.isArray(radii) ? radii[i] : radii;
    const a = points[(i - 1 + n) % n], b = points[(i + 1) % n];
    const u = unit(v, a), w = unit(v, b);
    if (!r) return { from: v, to: v };
    const half = Math.acos(Math.max(-1, Math.min(1, u[0] * w[0] + u[1] * w[1]))) / 2;
    const d = r / Math.tan(half), h = r / Math.sin(half);
    const from = [v[0] + u[0] * d, v[1] + u[1] * d], to = [v[0] + w[0] * d, v[1] + w[1] * d];
    const m = unit([0, 0], [u[0] + w[0], u[1] + w[1]]), c = [v[0] + m[0] * h, v[1] + m[1] * h];
    const a0 = Math.atan2(from[1] - c[1], from[0] - c[0]);
    let sweep = Math.atan2(to[1] - c[1], to[0] - c[0]) - a0;
    sweep = Math.atan2(Math.sin(sweep), Math.cos(sweep));
    return { from, to, arc: { c, r, a0, sweep } };
  });
  const prims = [];
  cut.forEach((k, i) => { if (k.arc) prims.push(k.arc); prims.push({ p: k.to, q: cut[(i + 1) % n].from }); });
  return { prims };
}
const unit = (from, to) => { const x = to[0] - from[0], y = to[1] - from[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };

const polar = (n, radius) => ({ prims: Array.from({ length: n }, (_, i) => {
  const at = (k) => { const t = (k / n) * TAU, r = radius(t); return [r * Math.cos(t), r * Math.sin(t)]; };
  return { p: at(i), q: at((i + 1) % n) };
}) });

function plate(rand, trap) {
  const W = rand.between(80, 160), H = W * rand.between(0.45, 0.8), R = rand.between(5, 12);
  const inset = rand.between(11, 15), r = rand.between(2.5, 4.5);
  // the trap: an inset, a corner and a hole that are near the others but not the same
  const right = trap ? inset + 1.2 : inset, odd = trap ? r + 0.6 : r;
  const radii = trap ? [R, R, R + 1.5, R] : R;
  const holes = [hole(inset, inset, r), hole(W - right, inset, r), hole(W - right, H - inset, odd), hole(inset, H - inset, r)];
  if (rand() < 0.6) holes.push(hole(W / 2 + (trap ? 1.5 : 0), H / 2, rand.between(8, Math.min(16, H / 4))));
  return { outline: rounded([[0, 0], [W, 0], [W, H], [0, H]], radii), holes, box: true, axes: true };
}

function flange(rand) {
  const R = rand.between(40, 75), n = rand.int(3, 8), circle = R * rand.between(0.68, 0.78), r = R * rand.between(0.07, 0.1), turn = rand.between(0, TAU);
  const holes = [hole(0, 0, R * rand.between(0.28, 0.4))];
  for (let i = 0; i < n; i++) holes.push(hole(circle * Math.cos(turn + (i / n) * TAU), circle * Math.sin(turn + (i / n) * TAU), r));
  return { outline: { circle: { c: [0, 0], r: R } }, holes };
}

function quad(rand) { // sides a few degrees from square: nothing here may be squared
  const W = rand.between(90, 140), H = W * rand.between(0.5, 0.7);
  const off = () => (rand() < 0.5 ? -1 : 1) * rand.between(0.05, 0.1);
  const points = [[0, 0], [W, 0], [W + H * off(), H], [H * off(), H + W * off() * 0.5]];
  const holes = [hole(W * 0.3, H * 0.45, rand.between(4, 7)), hole(W * 0.68, H * 0.52, rand.between(8, 11))];
  return { outline: rounded(points, rand.between(3, 7)), holes, axes: true };
}

function bracket(rand) {
  const W = rand.between(80, 130), H = rand.between(70, 110), a = rand.between(28, 40), b = rand.between(26, 38), r = rand.between(3.5, 5);
  const points = [[0, 0], [W, 0], [W, b], [a, b], [a, H], [0, H]];
  return { outline: rounded(points, [6, 6, 6, 8, 6, 6]), holes: [hole(a / 2, H - a / 2, r), hole(a / 2, b / 2, r), hole(W - b / 2, b / 2, r)], axes: true };
}

function link(rand) {
  const L = rand.between(60, 110), R = rand.between(14, 22), r = R * rand.between(0.35, 0.55);
  const outline = { prims: [
    { p: [0, -R], q: [L, -R] }, { c: [L, 0], r: R, a0: -Math.PI / 2, sweep: Math.PI },
    { p: [L, R], q: [0, R] }, { c: [0, 0], r: R, a0: Math.PI / 2, sweep: Math.PI },
  ] };
  return { outline, holes: [hole(0, 0, r), hole(L, 0, r)], axes: true };
}

function wheel(rand) { // a repeated tooth
  const n = rand.int(9, 16), R = rand.between(45, 65), deep = R * rand.between(0.12, 0.18);
  const outline = polar(n * 24, (t) => R - deep * Math.max(0, Math.min(1, 0.5 + 1.6 * Math.cos(n * t))));
  return { outline, holes: [hole(0, 0, R * rand.between(0.2, 0.3))] };
}

function blob(rand) { // organic: no part of it should become a perfect shape
  const R = rand.between(45, 65);
  const waves = [2, 3, 4, 5, 7].map((k) => [k, rand.between(0, 0.3 / k), rand.between(0, TAU)]);
  return { outline: polar(360, (t) => R * (1 + waves.reduce((s, [k, a, p]) => s + a * Math.cos(k * t + p), 0))), holes: [], organic: true };
}

function rosette(rand) { // organic and repeated
  const n = rand.int(5, 9), R = rand.between(45, 65), lean = rand.between(0.1, 0.3);
  return { outline: polar(540, (t) => R * (0.74 + 0.22 * Math.abs(Math.cos((n * t) / 2 + lean * Math.sin(n * t))) + 0.04 * Math.cos(2 * n * t))), holes: [hole(0, 0, R * 0.18)], organic: true, repeats: true };
}

// Only in the held-back set: kinds nothing was ever built against.
function cam(rand) {
  const R = rand.between(35, 55), e = rand.between(0.15, 0.3);
  return { outline: polar(360, (t) => R * (1 + e * Math.max(0, Math.cos(t)) ** 2)), holes: [hole(0, 0, R * 0.3)], organic: true, repeats: true };
}
function tee(rand) {
  const W = rand.between(90, 130), H = rand.between(70, 100), a = rand.between(24, 34), b = rand.between(24, 32);
  const points = [[W / 2 - a / 2, 0], [W / 2 + a / 2, 0], [W / 2 + a / 2, H - b], [W, H - b], [W, H], [0, H], [0, H - b], [W / 2 - a / 2, H - b]];
  return { outline: rounded(points, 4), holes: [hole(b / 2, H - b / 2, 4), hole(W - b / 2, H - b / 2, 4), hole(W / 2, a / 2, 4)], axes: true };
}

export const FAMILIES = { plate: (r) => plate(r, false), trap: (r) => plate(r, true), flange, quad, bracket, link, wheel, blob, rosette };
export const HELD_ONLY = { cam, tee };
