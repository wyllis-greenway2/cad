// A round face as four-sided pieces a smooth cage can be made of (`dec_smooth_cage`): a face of a cylinder, cone, ring (a round along a rim) or ball whose outline is the rectangle of its own two directions.
// Each piece turns a quarter at most, so that it is exactly a rational patch, told by the points at its ends and middles (`math/cage.ts`, `roundNet`).
import { edgesOf } from "./topo.mjs";

const TURN = 2 * Math.PI, KINDS = { CYLINDRE: [true, false], CONE: [true, false], TORUS: [true, true], SPHERE: [true, true] }; // (which of the two directions is an angle)

/**
 * A round end, as a cylinder's cap: a flat face bounded by one full circle. It is a square patch with its sides bent onto the circle, a quarter turn each, exactly; its corners stand where the circle's own
 * edge begins, which is where the wall beside it is cut into quarters, so the two join.
 */
function capPatch(face) {
  const edges = edgesOf(face);
  if (!edges.length || edges.some((e) => e.geomType !== "CIRCLE")) return null;
  const c = face.center, centre = [c.x, c.y, c.z], n = face.normalAt();
  const out = (p) => [p.x - centre[0], p.y - centre[1], p.z - centre[2]];
  const first = out(edges[0].pointAt(0)), radius = Math.hypot(...first);
  if (edges.some((e) => [0, 0.37, 0.71].some((t) => Math.abs(Math.hypot(...out(e.pointAt(t))) - radius) > 1e-5 * Math.max(1, radius)))) return null;
  const a = first.map((v) => v / radius), len = Math.hypot(n.x, n.y, n.z) || 1, up = [n.x / len, n.y / len, n.z / len];
  const b = [up[1] * a[2] - up[2] * a[1], up[2] * a[0] - up[0] * a[2], up[0] * a[1] - up[1] * a[0]];
  const at = (turn) => { const t = (turn * Math.PI) / 180; return centre.map((v, k) => v + radius * (Math.cos(t) * a[k] + Math.sin(t) * b[k])); };
  // (the corners at the circle's start and each quarter from it, anticlockwise seen from outside; `s[3 * j + i]`)
  const s = [at(0), at(45), at(90), at(-45), centre, at(135), at(-90), at(-135), at(180)];
  const w = Math.SQRT1_2;
  return [{ kind: "CAP", s, wu: w, wv: w }];
}

/** The pieces of a face, or null when it is not such a face. */
export function facePatches(face) {
  try {
    const angular = KINDS[face.geomType];
    if (face.geomType === "PLANE") return face.clone().innerWires().length ? null : capPatch(face);
    if (!angular || face.clone().innerWires().length) return null;
    const { uMin, uMax, vMin, vMax } = face.UVBounds;
    const span = [[uMin, uMax], [vMin, vMax]];
    // (every edge lies on a side of the rectangle, else the face is cut to some other outline)
    const onSide = (x, k) => {
      const [lo, hi] = span[k], tol = 1e-4 * Math.max(1, hi - lo);
      return [lo, hi].some((side) => { let d = x - side; if (angular[k]) d -= TURN * Math.round(d / TURN); return Math.abs(d) < tol; });
    };
    for (const e of edgesOf(face)) {
      const uv = face.uvCoordinates(e.pointAt(0.37));
      if (!onSide(uv[0], 0) && !onSide(uv[1], 1)) return null;
    }
    const surface = face._geomAdaptor();
    const at = (u, v) => { const q = surface.Value(u, v); const p = [q.X(), q.Y(), q.Z()]; q.delete?.(); return p; };
    const count = span.map(([lo, hi], k) => (angular[k] ? Math.max(1, Math.ceil((hi - lo) / (Math.PI / 2) - 1e-6)) : 1));
    const step = span.map(([lo, hi], k) => (hi - lo) / count[k]);
    const weight = step.map((s, k) => (angular[k] ? Math.cos(s / 2) : 1));
    // (u crossed with v has to point out of the part: else u is taken the other way)
    const um = (uMin + uMax) / 2, vm = (vMin + vMax) / 2, h = 1e-4;
    const du = at(um + h, vm).map((x, i) => x - at(um - h, vm)[i]), dv = at(um, vm + h).map((x, i) => x - at(um, vm - h)[i]);
    const n = face.normalAt();
    const turned = n.x * (du[1] * dv[2] - du[2] * dv[1]) + n.y * (du[2] * dv[0] - du[0] * dv[2]) + n.z * (du[0] * dv[1] - du[1] * dv[0]) < 0;
    const out = [];
    for (let b = 0; b < count[1]; b++) for (let a = 0; a < count[0]; a++) {
      const s = [];
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) s.push(at(uMin + step[0] * (a + (turned ? 2 - i : i) / 2), vMin + step[1] * (b + j / 2)));
      // (a side drawn down to a point, as at a ball's pole, has no four corners)
      const same = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 1e-5;
      if (same(s[0], s[2]) || same(s[6], s[8]) || same(s[0], s[6]) || same(s[2], s[8])) return null;
      out.push({ kind: face.geomType, s, wu: weight[0], wv: weight[1] });
    }
    return out;
  } catch { return null; } // (a surface the kernel cannot read is not offered)
}

/** The pieces of several faces that are one to the person, or null when any of them has none. */
export function patchesOf(faces) {
  const all = faces.map(facePatches);
  return all.every(Boolean) ? all.flat() : null;
}
