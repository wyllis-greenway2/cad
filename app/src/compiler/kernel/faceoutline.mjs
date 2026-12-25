/**
 * The outline of a picked flat face, kept in the step that picked it (`dec_split_face_both_pieces`, `in_3487`): when a cut put earlier in the history has divided the face again and its name cannot say which
 * pieces were picked, they are the ones that lie inside this outline. Pure, so the page (which writes it, from the triangles shown) and the kernel (which reads it) say the same.
 * The text: loops joined by `/`, the points of a loop by a space, a point as `x,y`: millimetres along the two directions of `basis` of the face's normal, so that a face moved along its facing reads the same.
 * Holes are loops too (a point is inside when a line from it crosses an odd number of sides).
 */

/** mm a point may be from the outline and count as on it: the sides of a curve are chords of it. */
const ON = 0.03;
/** mm a corner may be left out by, and the longest text before more are left out. */
const FINE = 0.01, LONGEST = 4000;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** The two directions in the plane of normal `n` that the outline is written along. */
function basis(n) {
  const u = cross(Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], n), l = Math.hypot(...u);
  const x = u.map((v) => v / l);
  return [x, cross(n, x)];
}
/** A point of the model in the plane's own two numbers. */
export function flatten(n, p) {
  const [u, v] = basis(n);
  return [dot(u, p), dot(v, p)];
}

/** How far `p` is from the side from `a` to `b`. */
function gap(p, a, b) {
  const x = b[0] - a[0], y = b[1] - a[1], l = x * x + y * y;
  const t = l > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / l)) : 0;
  return Math.hypot(p[0] - a[0] - x * t, p[1] - a[1] - y * t);
}
/** `p` against the sides `sides` (`[a, b]` pairs): "on" one, "in" the figure they enclose, or "out". */
function place(sides, p) {
  let odd = false;
  for (const [a, b] of sides) {
    if (gap(p, a, b) <= ON) return "on";
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < a[0] + ((p[1] - a[1]) / (b[1] - a[1])) * (b[0] - a[0])) odd = !odd;
  }
  return odd ? "in" : "out";
}
/** Whether `p` (the plane's two numbers) is inside the figure; on its sides too with `rim`. */
export function inside(sides, p, rim) {
  const at = place(sides, p);
  return at === "in" || (rim && at === "on");
}

/** The corners of a run that are needed to stay within `tol` of it (Douglas and Peucker). */
function thinned(pts, tol) {
  if (pts.length < 3) return pts;
  let far = 0, at = 0;
  for (let i = 1; i < pts.length - 1; i++) { const d = gap(pts[i], pts[0], pts[pts.length - 1]); if (d > far) { far = d; at = i; } }
  return far <= tol ? [pts[0], pts[pts.length - 1]] : [...thinned(pts.slice(0, at + 1), tol).slice(0, -1), ...thinned(pts.slice(at), tol)];
}
const written = new WeakMap(); // (a mesh -> its outline by normal: a step being dragged asks again at every frame)
export function outlineText(mesh, n) {
  if (!mesh || mesh.length < 9) return undefined;
  const by = written.get(mesh) ?? new Map(), key = n.join();
  if (!by.has(key)) { by.set(key, readOutline(mesh, n)); written.set(mesh, by); }
  return by.get(key);
}
/** The outline text of a flat face from its triangles (flat xyz, three corners each): the sides only one triangle has. Undefined when there is none to read. */
function readOutline(mesh, n) {
  const points = new Map(), sides = new Map();
  const point = (i) => { const p = [mesh[i], mesh[i + 1], mesh[i + 2]], k = p.map((v) => Math.round(v * 1e3)).join(); if (!points.has(k)) points.set(k, flatten(n, p)); return k; };
  for (let i = 0; i + 8 < mesh.length; i += 9) {
    const t = [point(i), point(i + 3), point(i + 6)];
    for (let j = 0; j < 3; j++) {
      const a = t[j], b = t[(j + 1) % 3];
      if (a === b) continue;
      const k = a < b ? `${a};${b}` : `${b};${a}`;
      if (sides.has(k)) sides.delete(k); else sides.set(k, [a, b]);
    }
  }
  const from = new Map();
  for (const [a, b] of sides.values()) for (const [x, y] of [[a, b], [b, a]]) from.set(x, [...(from.get(x) ?? []), y]);
  const used = new Set(), loops = [];
  const key = (a, b) => (a < b ? `${a};${b}` : `${b};${a}`);
  for (const [a, b] of sides.values()) {
    if (used.has(key(a, b))) continue;
    used.add(key(a, b));
    const run = [a, b];
    for (;;) {
      const at = run[run.length - 1], next = (from.get(at) ?? []).find((q) => !used.has(key(at, q)));
      if (next === undefined) break;
      used.add(key(at, next));
      run.push(next);
    }
    if (run.length > 3) loops.push(run.map((k) => points.get(k)));
  }
  if (!loops.length) return undefined;
  let text = "";
  for (let tol = FINE; tol < 1; tol *= 4) {
    // (a loop ends where it began: it is thinned in two halves, so that neither has its ends in one place)
    // (a hole too small to keep three corners is left out)
    text = loops.map((l) => { const h = l.length >> 1; return [...thinned(l.slice(0, h + 1), tol).slice(0, -1), ...thinned(l.slice(h), tol).slice(0, -1)]; }).filter((l) => l.length >= 3).map((l) => l.map((p) => p.map((v) => Math.round(v * 1e3) / 1e3 + 0).join()).join(" ")).join("/");
    if (text.length <= LONGEST) break;
  }
  return text && text.length <= LONGEST ? text : undefined;
}
/** The sides of an outline text; null when there is none that reads. */
export function sidesOf(text) {
  if (!text) return null;
  const out = [];
  for (const loop of String(text).split("/")) {
    const pts = loop.split(" ").map((p) => p.split(",").map(Number));
    if (pts.length < 3 || pts.some((p) => p.length !== 2 || !p.every(Number.isFinite))) return null;
    pts.forEach((p, i) => out.push([p, pts[(i + 1) % pts.length]]));
  }
  return out.length ? out : null;
}

/** How much of the figure `piece` lies inside `outline`: "in" all of it, "out" none, or "part". Both are sides in the same plane. */
function within(outline, piece) {
  const xs = piece.flatMap(([a, b]) => [a[0], b[0]]), ys = piece.flatMap(([a, b]) => [a[1], b[1]]);
  const lo = [Math.min(...xs), Math.min(...ys)], size = [Math.max(...xs) - lo[0], Math.max(...ys) - lo[1]];
  for (const count of [32, 160]) { // (a thin ring or a thin L: looked at again, closer)
    let held = 0, not = 0;
    for (let i = 0; i < count; i++) for (let j = 0; j < count; j++) {
      const p = [lo[0] + (size[0] * (i + 0.5)) / count, lo[1] + (size[1] * (j + 0.5)) / count];
      if (place(piece, p) !== "in") continue;
      const at = place(outline, p);
      if (at === "in") held++; else if (at === "out") not++;
    }
    const all = held + not;
    if (all) return not <= all * 0.01 ? "in" : held <= all * 0.01 ? "out" : "part";
  }
  return "part";
}

/**
 * Which of the flat faces `kin` lie inside the outline a step kept (`text`, of the face of normal `n`, picked at `point`). `sidesIn(m)`: the sides of face `m` as it is now, flattened by `n`; null when it cannot
 * be read. `{ inside }`: the faces wholly inside, none when the step's point is on none of them and they do not reach across the outline (what was picked may have moved away, and another piece come into its place); `partial`: some face is partly inside, so which were picked cannot be told. Null when the outline does not serve (none, or the step's own point is not in it: it
 * was written of another place).
 */
export function piecesWithin(text, n, point, kin, sidesIn) {
  const outline = sidesOf(text);
  if (!outline || (point && !inside(outline, flatten(n, point), true))) return null;
  const found = [];
  let partial = false;
  for (const m of kin) {
    if (m.kind || dot(m.n, n) < 1 - 1e-6) continue;
    const sides = sidesIn(m);
    const at = sides ? within(outline, sides) : "part";
    if (at === "in") found.push(m); else if (at === "part") partial = true;
  }
  // (a point now on no piece was cut away, when what is left still reaches every side of the outline's box; else the face has moved)
  const reach = (sides) => [0, 1].flatMap((k) => [Math.min(...sides.map((s) => s[0][k])), Math.max(...sides.map((s) => s[0][k]))]);
  const spans = () => { const left = reach(found.flatMap((m) => sidesIn(m))); return reach(outline).every((v, i) => Math.abs(v - left[i]) <= ON); };
  const here = !point || found.some((m) => inside(sidesIn(m), flatten(n, point), true)) || (found.length > 0 && spans());
  return { inside: here ? found : [], partial };
}
