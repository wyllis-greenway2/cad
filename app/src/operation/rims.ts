// Round edges of the body that share an axis and a centre (the rims of a ring, of a stepped post): when a size changes they move, and a step that rounds one of them has to find it again.
// Which rim it was is told by its place in the row, smallest to largest, at the time the step was made; nearness to where it was is not enough (a rim that grows past its neighbour's old size would
// be taken for the neighbour).
import type { Ref } from "../shared/ref.ts";
import type { Scene } from "./scene.ts";
import type { Vec3 } from "../math/vec.ts";
import { sub, dot } from "../math/vec.ts";
import { normalOfPlane, pointOf } from "./part.ts";

/** For each line: `k/n` if it is a round rim (the k-th of n rims on one axis line, counted from the lowest and, at one height, the smallest), else `-`. Comma-joined, in the order of `refs`. */
export function rimRanks(scene: Scene, refs: readonly Ref[]): string {
  const r4 = (v: number) => Math.round(v * 1e3) / 1e3;
  // the rims of one axis line: a rim moves along its axis when the part is made taller, and across it never, so the line is what they share; their order along it is what stays
  const axisOf = (c: { center: readonly number[]; normal: readonly number[] }): number => { const a = c.normal.map(Math.abs); const m = Math.max(...a); return m > 0.9999 ? a.indexOf(m) : -1; };
  const family = (c: { center: readonly number[]; normal: readonly number[] }) => { const ax = axisOf(c); return ax < 0 ? `${c.center.map(r4).join(",")}|${c.normal.map((v) => Math.abs(r4(v))).join(",")}` : `${ax}|${c.center.filter((_, i) => i !== ax).map(r4).join(",")}`; };
  const place = (c: { center: readonly number[]; normal: readonly number[]; radius: number }) => { const ax = axisOf(c); return `${ax < 0 ? 0 : r4(c.center[ax]!)}/${r4(c.radius)}`; };
  const rows = new Map<string, Map<string, [number, number]>>();
  for (const p of Object.values(scene.parts)) {
    if (p.kind !== "line" || p.origin !== "body" || !p.circle) continue;
    const k = family(p.circle);
    const ax = axisOf(p.circle);
    rows.set(k, (rows.get(k) ?? new Map()).set(place(p.circle), [ax < 0 ? 0 : r4(p.circle.center[ax]!), r4(p.circle.radius)]));
  }
  const out = refs.map((r) => {
    const p = scene.parts[r];
    if (p?.kind !== "line" || !p.circle) return "-";
    const row = [...(rows.get(family(p.circle)) ?? new Map()).entries()].sort((a, b) => a[1][0] - b[1][0] || a[1][1] - b[1][1]).map((e) => e[0]);
    return `${row.indexOf(place(p.circle))}/${row.length}`;
  });
  return out.every((x) => x === "-") ? "" : out.join(",");
}

/**
 * The flat faces of the body that a straight edge lies on (one or two): the faces a chamfer with a distance along each face measures along (`dec_chamfer_two_distances`).
 */
export function facesOfEdge(scene: Scene, ref: Ref): Extract<Scene["parts"][string], { kind: "plane" }>[] {
  const get = (r: Ref) => scene.parts[r];
  const l = scene.parts[ref];
  if (l?.kind !== "line" || l.circle || l.mid) return [];
  const [a, b] = [pointOf(get, l.a), pointOf(get, l.b)];
  if (!a || !b) return [];
  const mid: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  return Object.values(scene.parts).filter((f): f is Extract<typeof f, { kind: "plane" }> => {
    if (f.kind !== "plane" || f.origin !== "body" || f.curved || f.rounded || !f.mesh || f.mesh.length < 9) return false;
    const n = normalOfPlane(f);
    if (Math.abs(dot(n, sub(a, f.at))) > 1e-3 || Math.abs(dot(n, sub(b, f.at))) > 1e-3) return false;
    const m = f.mesh;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i + 2 < m.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, m[i + k]!); hi[k] = Math.max(hi[k]!, m[i + k]!); }
    return mid.every((v, k) => v >= lo[k]! - 1e-3 && v <= hi[k]! + 1e-3);
  });
}

/** The round face (a cylinder wall or a turned one) that has a straight edge as a side, its outward direction at the edge's middle and that middle; null if no round face does. */
export function roundNeighbour(scene: Scene, ref: Ref): { face: Extract<Scene["parts"][string], { kind: "plane" }>; out: Vec3; mid: Vec3 } | null {
  const get = (r: Ref) => scene.parts[r];
  const l = scene.parts[ref];
  if (l?.kind !== "line" || l.circle || l.mid) return null;
  const [a, b] = [pointOf(get, l.a), pointOf(get, l.b)];
  if (!a || !b) return null;
  const mid: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const hasVertex = (m: readonly number[], p: Vec3) => { for (let i = 0; i + 2 < m.length; i += 3) if (Math.abs(m[i]! - p[0]) < 1e-3 && Math.abs(m[i + 1]! - p[1]) < 1e-3 && Math.abs(m[i + 2]! - p[2]) < 1e-3) return true; return false; };
  for (const f of Object.values(scene.parts)) {
    if (f.kind !== "plane" || f.origin !== "body" || !f.mesh || f.mesh.length < 9) continue;
    const c = f.curved ?? (f.round && f.radius ? { axis: f.round.axis, dir: f.round.dir, center: f.round.center, convex: f.round.convex } : null);
    if (!c || !hasVertex(f.mesh, a) || !hasVertex(f.mesh, b)) continue;
    const d: Vec3 = c.dir ?? [c.axis === 0 ? 1 : 0, c.axis === 1 ? 1 : 0, c.axis === 2 ? 1 : 0];
    const r = sub(mid, c.center), along = dot(r, d);
    const out: Vec3 = [r[0] - d[0] * along, r[1] - d[1] * along, r[2] - d[2] * along];
    const len = Math.hypot(out[0], out[1], out[2]);
    if (len < 1e-9) continue;
    const k = (c.convex ? 1 : -1) / len; // (a hole's surface faces its axis)
    return { face: f, out: [out[0] * k, out[1] * k, out[2] * k], mid };
  }
  return null;
}
/**
 * Whether a straight edge runs where a flat face meets a round one without a corner (the round face leaves it along the flat one, as a post wall does where it is drawn out of a flat wall): a chamfer has no corner to cut there, and
 * the kernel refuses it. Found from the round face's axis and the edge's middle: the face's outward direction there against the flat face's (`in_2214`).
 */
export function meetsSmoothly(scene: Scene, ref: Ref): boolean {
  const out = roundNeighbour(scene, ref)?.out;
  return !!out && facesOfEdge(scene, ref).some((f) => Math.abs(dot(normalOfPlane(f), out)) > 1 - 1e-4);
}

/**
 * The flat faces each straight edge lies between, as a signature (their outward normals, sorted: `nx:ny:nz/nx:ny:nz`), one per ref, joined by `|` (empty where the edge is not between two flat faces).
 * A fillet or chamfer finds its edge again by it after sizes changed: the edge of a block between its +x and +y faces is that one whatever the block has grown to.
 */
export function edgeSignatures(scene: Scene, refs: readonly Ref[]): string {
  const get = (r: Ref) => scene.parts[r];
  const flats = Object.values(scene.parts).filter((p): p is Extract<typeof p, { kind: "plane" }> => p.kind === "plane" && p.origin === "body" && !p.curved && !p.rounded && !!p.mesh && p.mesh.length >= 9);
  const out = refs.map((r) => {
    const l = scene.parts[r];
    if (l?.kind !== "line" || l.circle || l.mid) return "";
    const [a, b] = [pointOf(get, l.a), pointOf(get, l.b)];
    if (!a || !b) return "";
    const mid: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    const ns = flats.filter((f) => {
      const n = normalOfPlane(f);
      if (Math.abs(dot(n, sub(a, f.at))) > 1e-3 || Math.abs(dot(n, sub(b, f.at))) > 1e-3) return false;
      const m = f.mesh!; // the edge is on the face itself, not only in its plane
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i + 2 < m.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, m[i + k]!); hi[k] = Math.max(hi[k]!, m[i + k]!); }
      return mid.every((v, k) => v >= lo[k]! - 1e-3 && v <= hi[k]! + 1e-3);
    }).map((f) => normalOfPlane(f).map((v) => (Math.round(v * 1e3) / 1e3 || 0).toString()).join(":")).sort();
    return ns.length === 2 ? ns.join("/") : "";
  });
  return out.every((x) => !x) ? "" : out.join("|");
}
