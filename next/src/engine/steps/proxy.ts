// The stand-in a step offers (`dec_render_ladder`, "the proxy a step offers"): a box of where its body will be, worked out from the step's numbers and what its inputs offered, without the kernel and in no time. A stand-in is a drawing, not a bound: it is replaced by the real surface and nothing is ever skipped because of it. A kind that says nothing gets the box of its first input (a body the step changes is mostly where it was); a sketch with nothing said gets none.
import { planeOf } from "./plane.ts";
import type { Step } from "./steps.ts"; // (types only: the page uses this file and must not take the kernel with it)

type V3 = [number, number, number];
/** a box, and for a sketch the way it faces (an extrude pulls along it) */
export interface Box {
  lo: V3;
  hi: V3;
  normal?: V3;
}
/** where the body will be, from the numbers and the boxes of the inputs (null: no box); never runs the kernel */
type Proxy = (params: Readonly<Record<string, any>>, inputs: (Box | null)[]) => Box | null;
/** what each kind says of itself (a kind that is not here: see `proxiesOf`); a new kind that builds models adds its own line here */
const said: Record<string, Proxy> = {};
/** the kinds that give a sketch, by name (a test checks the list against the kinds themselves: the page may not take the kernel in to ask) */
export const OUTPUTS_SKETCH = new Set(["sketchPolygon", "sketchCircle", "sketchOnFace", "sketch", "sketchCopy", "dimension"]);
const around = (pts: V3[], normal?: V3): Box => {
  const lo: V3 = [Infinity, Infinity, Infinity],
    hi: V3 = [-Infinity, -Infinity, -Infinity];
  for (const p of pts)
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i]!, p[i]!);
      hi[i] = Math.max(hi[i]!, p[i]!);
    }
  return { lo, hi, ...(normal ? { normal } : {}) };
};
const corners = (b: Box): V3[] => {
  const out: V3[] = [];
  for (const x of [b.lo[0], b.hi[0]]) for (const y of [b.lo[1], b.hi[1]]) for (const z of [b.lo[2], b.hi[2]]) out.push([x, y, z]);
  return out;
};
const union = (a: Box, b: Box): Box => around([...corners(a), ...corners(b)]);
const shifted = (b: Box, by: V3): Box => around(corners(b).map((p) => [p[0] + by[0], p[1] + by[1], p[2] + by[2]] as V3));
const isV3 = (v: unknown): v is V3 => Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === "number" && isFinite(x));

said["sketchPolygon"] = (p) => {
  const pts = p.points as [number, number][] | undefined;
  if (!pts?.length) return null;
  const pl = planeOf(p);
  return around(pts.map((q) => pl.at(q[0], q[1]) as V3), pl.normal as V3);
};
said["sketchCircle"] = (p) => {
  const r = Number(p.r);
  if (!(r > 0)) return null;
  const pl = planeOf(p),
    c = (p.center as [number, number] | undefined) ?? [0, 0];
  return around([[-r, -r], [r, -r], [r, r], [-r, r]].map((q) => pl.at(c[0] + q[0]!, c[1] + q[1]!) as V3), pl.normal as V3);
};
said["extrude"] = (p, [sk]) => {
  const d = Number(p.d),
    n = (isV3(p.dir) ? p.dir : sk?.normal) as V3 | undefined;
  if (!sk || !n || !isFinite(d)) return null;
  const len = Math.hypot(...n) || 1;
  return union(sk, shifted(sk, [(n[0] / len) * d, (n[1] / len) * d, (n[2] / len) * d]));
};
said["combine"] = (p, [a, b]) => (!a ? null : !b || p.mode === "cut" ? a : p.mode === "intersect" ? a : union(a, b));
said["move"] = (p, [a]) => {
  if (!a || !isV3(p.by)) return a ?? null;
  const part = p.body && p.body !== "all"; // (one body of several moved: the box has both where it was and where it goes)
  return part ? union(a, shifted(a, p.by)) : shifted(a, p.by);
};
said["turn"] = (p, [a]) => {
  if (!a || !isV3(p.axis) || !isFinite(Number(p.deg))) return a ?? null;
  const k = Math.hypot(...p.axis) || 1,
    u = p.axis.map((x: number) => x / k) as V3,
    t = (Number(p.deg) * Math.PI) / 180,
    c = Math.cos(t),
    s = Math.sin(t),
    o = (isV3(p.pivot) ? p.pivot : [0, 0, 0]) as V3;
  const turned = corners(a).map((q) => {
    const v: V3 = [q[0] - o[0], q[1] - o[1], q[2] - o[2]],
      cr: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
      dt = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
    return [0, 1, 2].map((i) => o[i]! + v[i]! * c + cr[i]! * s + u[i]! * dt * (1 - c)) as V3;
  });
  const b = around(turned);
  return p.body && p.body !== "all" ? union(a, b) : b;
};

/** the stand-in of each step of a recipe (null: none); a step that cannot be said (odd numbers) has none and the steps after it work from what they have */
export function proxiesOf(steps: readonly Step[]): Map<string, Box | null> {
  const out = new Map<string, Box | null>();
  for (const s of steps) {
    const f = said[s.kind],
      ins = s.inputs.map((id) => out.get(id) ?? null);
    let b: Box | null = null;
    try {
      b = f ? f(s.params, ins) : OUTPUTS_SKETCH.has(s.kind) ? null : (ins[0] ?? null);
    } catch {
      b = null;
    }
    out.set(s.id, b);
  }
  return out;
}
/** the stand-in of the model a recipe makes: the box of the last step that gives a body and has one */
export function standInOf(steps: readonly Step[]): Box | null {
  const all = proxiesOf(steps);
  for (let i = steps.length - 1; i >= 0; i--) {
    const s = steps[i]!;
    if (!OUTPUTS_SKETCH.has(s.kind) && all.get(s.id)) return all.get(s.id)!;
  }
  return null;
}
