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
