// How the face of one part comes onto the face of another (`dec_connect_tool`), used by the page to find the twist and by the kernel to cut the second face to fit while both parts stay where they are. Pure.
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };

/** `v` turned `deg` degrees about the direction `axis` (the right hand rule). */
export function spin(v, axis, deg) {
  const k = unit(axis), r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r), x = cross(k, v), along = dot(k, v) * (1 - c);
  return [0, 1, 2].map((i) => v[i] * c + x[i] * s + k[i] * along);
}
/** The turns, in order, that bring a face whose way out is `a` to face the one whose way out is `b`, then turn it `twist` degrees in that plane. */
export function turnsOf(a, b, twist) {
  const from = unit(a), to = unit(b).map((v) => -v), c = dot(from, to), turns = [];
  if (c < -1 + 1e-9) turns.push({ axis: unit(cross(from, Math.abs(from[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), deg: 180 });
  else if (c < 1 - 1e-12) turns.push({ axis: unit(cross(from, to)), deg: (Math.acos(c) * 180) / Math.PI });
  if (twist) turns.push({ axis: unit(b), deg: twist });
  return turns;
}

/**
 * Where the outline of a smaller face goes on a larger one (`dec_connect_tool`): in the larger face's own two numbers. `outline`: the straight pieces of its outline (a curve in short ones), each its two ends; `profile`: the smaller face's corners about its own middle, as they lie
 * once it faces the larger one. `spec`: for each of the two ways, centred (`c`, shifted by `d`) or its side `d` in from the low (`lo`) or high (`hi`) side. Returns the middle's place, the two ways and the extents along them.
 */
export function placeOn(outline, profile, spec) {
  const sides = new Map();
  outline.forEach(([p, q]) => {
    let x = q[0] - p[0], y = q[1] - p[1];
    const l = Math.hypot(x, y);
    if (l < 1e-9) return;
    x /= l; y /= l;
    if (x < -1e-6 || (Math.abs(x) <= 1e-6 && y < 0)) { x = -x; y = -y; }
    const key = Math.round(Math.atan2(y, x) * 1000);
    const was = sides.get(key) ?? { way: [x, y], length: 0 };
    was.length += l;
    sides.set(key, was);
  });
  // (the frame is the way most of the outline runs; of equals the one nearer the first of the two numbers)
  const e1 = [...sides.values()].sort((a, b) => (Math.abs(a.length - b.length) > 1e-3 ? b.length - a.length : Math.abs(b.way[0]) - Math.abs(a.way[0])))[0]?.way ?? [1, 0];
  const e2 = [-e1[1], e1[0]];
  const span = (points, way) => { const at = points.map((p) => p[0] * way[0] + p[1] * way[1]); return [Math.min(...at), Math.max(...at)]; };
  const ends = outline.flat(), big = [span(ends, e1), span(ends, e2)], small = [span(profile, e1), span(profile, e2)];
  const t = [spec.x, spec.y].map((s, i) => (s.mode === "lo" ? big[i][0] + s.d - small[i][0] : s.mode === "hi" ? big[i][1] - s.d - small[i][1] : (big[i][0] + big[i][1]) / 2 - (small[i][0] + small[i][1]) / 2 + s.d));
  return { at: [e1[0] * t[0] + e2[0] * t[1], e1[1] * t[0] + e2[1] * t[1]], e1, e2, t, big, small };
}
/** The step's text of a place (`xmode,d,ymode,d,turn`), and back. */
export const placeText = (s) => [s.x.mode, s.x.d, s.y.mode, s.y.d, s.deg].join(",");
export const placeOfText = (text) => { const [xm, xd, ym, yd, deg] = String(text).split(","); return { x: { mode: xm, d: Number(xd) }, y: { mode: ym, d: Number(yd) }, deg: Number(deg) }; };
/** Places laid on a face, when it has changed size since (`dec_connect_tool`): each stays as far in from the edges, those between spread to suit. `was`, `now`: half the face's size along each of its two numbers. */
export function stretched(offsets, was, now) {
  const k = [0, 1].map((i) => {
    const out = Math.max(0, ...offsets.map((o) => Math.abs(o[i])));
    const inset = was[i] - out;
    return out > 1e-9 && was[i] - inset > 1e-9 && Math.abs(now[i] - was[i]) > 1e-6 ? Math.max(0, now[i] - inset) / out : 1;
  });
  return offsets.map((o) => [o[0] * k[0], o[1] * k[1]]);
}
