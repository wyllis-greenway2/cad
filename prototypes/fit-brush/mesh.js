// The model as points and triangles, and which of its points a touch of the brush takes hold of.
import { add, cross, dot, sub, unit, fit } from "./fit.js";

/** Reads a binary STL, corners at the same place made one point. */
export function readStl(buffer) {
  const data = new DataView(buffer), count = data.getUint32(80, true);
  if (84 + 50 * count > buffer.byteLength) throw new Error("not a binary STL");
  const seen = new Map(), points = [], tris = new Uint32Array(3 * count);
  for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) {
    const at = 84 + 50 * i + 12 + 12 * k, p = [0, 4, 8].map((o) => data.getFloat32(at + o, true));
    const key = p.map((x) => Math.round(x * 1e4)).join(",");
    let n = seen.get(key);
    if (n === undefined) { n = points.length; points.push(p); seen.set(key, n); }
    tris[3 * i + k] = n;
  }
  const next = points.map(() => new Set());
  for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) {
    const a = tris[3 * i + k], b = tris[3 * i + ((k + 1) % 3)];
    next[a].add(b); next[b].add(a);
  }
  return { points, tris, next: next.map((s) => [...s]), triangles: new Map() };
}

export function writeStl({ points, tris }) {
  const count = tris.length / 3, buffer = new ArrayBuffer(84 + 50 * count), data = new DataView(buffer);
  data.setUint32(80, count, true);
  for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) points[tris[3 * i + k]].forEach((x, o) => data.setFloat32(84 + 50 * i + 12 + 12 * k + 4 * o, x, true));
  return buffer;
}

/** The way the surface faces at each point, evened out `rounds` times so that bumps do not count as edges. */
export function normals({ points, tris, next }, rounds = 3) {
  let n = points.map(() => [0, 0, 0]);
  for (let i = 0; i < tris.length; i += 3) {
    const [a, b, c] = [tris[i], tris[i + 1], tris[i + 2]], f = cross(sub(points[b], points[a]), sub(points[c], points[a]));
    for (const v of [a, b, c]) n[v] = add(n[v], f);
  }
  n = n.map(unit);
  for (let r = 0; r < rounds; r++) n = n.map((own, i) => unit(next[i].reduce((sum, j) => add(sum, n[j]), own)));
  return n;
}

/** The points joined to `seed` over the surface, within `reach` of `centre`, without going round a sharp edge. */
function patch(mesh, facing, seed, centre, reach, bend) {
  const least = Math.cos((bend * Math.PI) / 180), out = [seed], seen = new Set(out);
  for (let k = 0; k < out.length; k++) for (const j of mesh.next[out[k]]) {
    if (seen.has(j) || Math.hypot(...sub(mesh.points[j], centre)) > reach) continue;
    seen.add(j);
    // (neighbour against neighbour finds the sharp edge; against the seed stops it going too far round)
    if (dot(facing[j], facing[out[k]]) > 0.8 && dot(facing[j], facing[seed]) > least) out.push(j);
  }
  return out;
}

/**
 * One touch of the brush at `centre`. Returns the surface used (to be handed back as `held`) and how far points moved, or null.
 * `strength` 0 to 1; `want` as `fit` takes it; `held`: a surface kept from the start of the stroke.
 */
export function dab(mesh, facing, seed, centre, { radius, strength, want = "auto", bend = 50, held = null }) {
  const around = patch(mesh, facing, seed, centre, radius * 1.3, bend);
  const share = (i) => { const d = Math.hypot(...sub(mesh.points[i], centre)) / radius; return d >= 1 ? 0 : (1 - d * d) ** 2; };
  const shape = held ?? fit(around.map((i) => mesh.points[i]), around.map((i) => facing[i]), around.map((i) => 0.25 + share(i)), want);
  if (!shape) return null;
  let most = 0;
  const moved = [];
  for (const i of around) {
    // full strength over the middle, fading over the outer half
    const d = Math.hypot(...sub(mesh.points[i], centre)) / radius, t = Math.min(1, Math.max(0, (1 - d) * 2));
    const k = strength * t * t * (3 - 2 * t);
    if (k <= 0) continue;
    const to = shape.near(mesh.points[i]), step = sub(to, mesh.points[i]), far = Math.hypot(...step);
    if (far > radius * 0.5) continue; // (another part of the model, which the surface does not speak for)
    moved.push([i, mesh.points[i]]);
    mesh.points[i] = add(mesh.points[i], step, k);
    most = Math.max(most, k * far);
  }
  return { shape, moved, most };
}
