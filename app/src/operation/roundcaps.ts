// What can be done to the edges a person has selected for a fillet or a chamfer, worked out once (`dec_edge_round_description`): which of them can be rounded (an edge where a flat face runs into a round one without a corner has
// nothing to round), what kind of size they can take (one number, a size at each end, a rim's), the largest size, and the faces a chamfer's first distance can be measured along. `startOp` makes it and keeps it on the
// operation (`Op.round`); the options bar, the arrows, the bubbles and the keys read it and decide none of this again. Knows nothing of the interface.
import type { Ref } from "../shared/ref.ts";
import type { Scene } from "./scene.ts";
import type { Part } from "./part.ts";
import type { Vec3 } from "../math/vec.ts";
import { sub, dot, normalize } from "../math/vec.ts";
import { normalOfPlane, pointOf } from "./part.ts";

/** A face a chamfer's first distance can be measured along: `spec` is `nx,ny,nz,d,px,py,pz` (its outward direction at the edge, the offset along it, a point on it), which is what the step records as `face`. */
export interface RoundFace { ref: Ref; spec: string }
export interface RoundCaps {
  /** the selected edges that can be rounded, in the order selected */
  edges: Ref[];
  /** the selected edges left out, and so not rounded: they meet the face beside them without a corner */
  dropped: Ref[];
  /** every edge can have a size at each end (none is a rim): Variable is offered */
  vary: boolean;
  /** every edge is a rim (a circle): a size that changes round it has no end of its own */
  rimVary: boolean;
  /** Fillet or Chamfer can be chosen on the bar: the edges are all straight, or all rims, a rim being one closed edge or the two half circles of one (`in_2991` row 25, `in_3017`) */
  kinds: boolean;
  /** the largest size the edges can take, from the faces they lie between (`in_2015`); undefined when nothing can be told */
  limit?: number;
  /** the faces the first distance can lie along, in a fixed order (the Swap goes between them); empty: Two distances is not offered */
  faces: RoundFace[];
  twoDistances: boolean;
  swap: boolean;
}
export type RoundResult = { ok: true; caps: RoundCaps } | { ok: false; why: string };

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
  if (l.sides && l.sides.every((x) => x.plane)) return null; // (the kernel says every surface beside the edge is flat: there is no round neighbour, whatever the faces' triangles share, `in_2255`)
  const [a, b] = [pointOf(get, l.a), pointOf(get, l.b)];
  if (!a || !b) return null;
  const mid: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const cyls = (l.sides ?? []).flatMap((x) => (x.cyl ? [x.cyl] : []));
  const hasVertex = (m: readonly number[], p: Vec3) => { for (let i = 0; i + 2 < m.length; i += 3) if (Math.abs(m[i]! - p[0]) < 1e-3 && Math.abs(m[i + 1]! - p[1]) < 1e-3 && Math.abs(m[i + 2]! - p[2]) < 1e-3) return true; return false; };
  for (const f of Object.values(scene.parts)) {
    if (f.kind !== "plane" || f.origin !== "body" || !f.mesh || f.mesh.length < 9) continue;
    const c = f.curved ?? (f.round && f.radius ? { axis: f.round.axis, dir: f.round.dir, center: f.round.center, convex: f.round.convex } : null);
    if (!c) continue;
    const d: Vec3 = c.dir ?? [c.axis === 0 ? 1 : 0, c.axis === 1 ? 1 : 0, c.axis === 2 ? 1 : 0];
    if (cyls.length) { // the kernel named the round surface beside the edge: the face part that is that cylinder (the same axis, the same radius), `in_2270`
      const radius = f.curved?.radius ?? f.radius;
      const same = cyls.some((q) => {
        if (Math.abs(Math.abs(dot(d, q.d)) - 1) > 1e-6 || !radius || Math.abs(radius - q.r) > 1e-3 * Math.max(1, q.r)) return false;
        const o = sub(c.center, q.o), along = dot(o, q.d);
        return Math.hypot(o[0] - q.d[0] * along, o[1] - q.d[1] * along, o[2] - q.d[2] * along) < 1e-3 * Math.max(1, q.r);
      });
      if (!same) continue;
    } else if (!hasVertex(f.mesh, a) || !hasVertex(f.mesh, b)) continue; // (no cylinder named, a cone or a turned surface: found as before, by the edge's ends among the face's triangle corners)
    const r = sub(mid, c.center), along = dot(r, d);
    const out: Vec3 = [r[0] - d[0] * along, r[1] - d[1] * along, r[2] - d[2] * along];
    const len = Math.hypot(out[0], out[1], out[2]);
    if (len < 1e-9) continue;
    const radius = f.curved?.radius ?? f.radius;
    if (radius && Math.abs(len - radius) > 1e-3 * Math.max(1, radius)) continue; // (a side of the wall lies ON it: a chord whose ends are on the wall, cut across a post, runs through the inside and is no side of it, so it has a corner to round)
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
  const line = scene.parts[ref];
  if (line?.kind === "line" && (line.circle || line.mid)) return false; // (a curved edge keeps its arrow whatever the kernel says of its seam, `in_2258`)
  if (line?.kind === "line" && line.smooth !== undefined) return line.smooth; // (the kernel's own answer: the two surfaces beside the edge have the same direction at it, `in_2255`)
  const out = roundNeighbour(scene, ref)?.out;
  return !!out && facesOfEdge(scene, ref).some((f) => Math.abs(dot(normalOfPlane(f), out)) > 1 - 1e-4);
}


/**
 * The largest round or chamfer the edges can take: the least, over the edges and the faces each lies on, of how far the face goes from the edge. The rim of a post on its flat end: the rim's radius (less a
 * hole's, if the end has one about the same middle); on its wall: the wall's height. A straight edge: the width of each face across it. A hair less, so a face is never taken away to nothing, which the
 * kernel does not make. Two selected rims about one axis on one face (a hole's mouth and floor on its wall, `in_3363`) share what lies between them, so each gets half: past that the two rounds run past each other.
 * Undefined when nothing can be told (a curve that is no circle).
 */
function edgeLimit(scene: Scene, lines: readonly Part[]): number | undefined {
  const faces = Object.values(scene.parts).filter((p): p is Extract<Part, { kind: "plane" }> => p.kind === "plane" && p.origin === "body" && !!p.mesh && p.mesh.length >= 9);
  let limit = Infinity;
  const rims = lines.flatMap((l) => (l.kind === "line" && l.circle ? [l.circle] : []));
  for (const l of lines) {
    if (l.kind !== "line") continue;
    const [pa, pb] = [scene.parts[l.a], scene.parts[l.b]];
    if (pa?.kind !== "corner" || pb?.kind !== "corner") continue;
    const c = l.circle;
    if (!c) continue; // (only rims stop: a straight edge past its size crosses the faces beside it, which is valid and wanted, `dec_edits_saturate`, `in_405`; the testing session of `in_2019` found the limit held those too)
    const axis = c ? normalize(c.normal) : normalize(sub(pb.at, pa.at));
    const from = c ? c.center : pa.at;
    const split = (p: Vec3): [number, number] => { const d = sub(p, from), z = dot(d, axis); return [Math.hypot(d[0] - z * axis[0], d[1] - z * axis[1], d[2] - z * axis[2]), z]; }; // (how far from the axis, how far along it)
    const dist = (p: Vec3): number => { const [rho, z] = split(p); return c ? Math.hypot(rho - c.radius, z) : rho; };
    for (const f of faces) {
      const m = f.mesh!;
      let on = 0, far = 0, flat = true, least = Infinity, most = 0;
      for (let i = 0; i + 2 < m.length; i += 3) { const p: Vec3 = [m[i]!, m[i + 1]!, m[i + 2]!], d = dist(p); if (d < 1e-3) on++; far = Math.max(far, d); if (c) { const [rho, z] = split(p); if (Math.abs(z) > 1e-3) flat = false; least = Math.min(least, rho); most = Math.max(most, rho); } }
      if (on < 2) continue;
      // (the flat end a rim goes round: its triangles may have no point in the middle, so it is told by its being flat: the rim's radius, less a hole's)
      // (a flat face that lies outside the circle is the face a hole is in: it goes as far as its points do)
      const reach = c && flat && most <= c.radius + 1e-3 ? (least < c.radius - 1e-3 && least > 1e-3 ? c.radius - least : c.radius) : far;
      if (reach > 1e-6) limit = Math.min(limit, reach);
      // (another selected rim on this face, about the same axis: half of the way to it. The two halves of one rim are no way apart and are passed over)
      for (const other of rims) {
        const [off, z] = split(other.center), gap = Math.hypot(other.radius - c.radius, z);
        if (gap < 1e-3 || off > 1e-3 || Math.abs(dot(normalize(other.normal), axis)) < 1 - 1e-6) continue;
        let onOther = 0;
        for (let i = 0; i + 2 < m.length; i += 3) { const [rho, h] = split([m[i]!, m[i + 1]!, m[i + 2]!]); if (Math.hypot(rho - other.radius, h - z) < 1e-3) onOther++; }
        if (onOther >= 2) limit = Math.min(limit, gap / 2);
      }
    }
  }
  return Number.isFinite(limit) ? limit * 0.999 : undefined;
}

/** The faces a chamfer's first distance can be measured along (`dec_chamfer_two_distances`): the flat faces every edge lies on; with one edge between one flat face and a round one, the round face too (its direction at the edge stands for it). */
function roundFaces(scene: Scene, refs: readonly Ref[]): RoundFace[] {
  const per = refs.map((r) => facesOfEdge(scene, r));
  const common = (per[0] ?? []).filter((f) => per.every((list) => list.some((g) => g.ref === f.ref)));
  const specOf = (n: Vec3, d: number, m: readonly number[]): string => [...n, d, (m[0]! + m[3]! + m[6]!) / 3, (m[1]! + m[4]! + m[7]!) / 3, (m[2]! + m[5]! + m[8]!) / 3].join(",");
  const out: RoundFace[] = common.map((f) => { const n = normalOfPlane(f); return { ref: f.ref, spec: specOf(n, dot(n, f.at), f.mesh!) }; });
  const round = refs.length === 1 && common.length === 1 ? roundNeighbour(scene, refs[0]!) : null;
  if (round?.face.mesh && round.face.mesh.length >= 9) out.push({ ref: round.face.ref, spec: specOf(round.out, dot(round.out, round.mid), round.face.mesh) });
  return out.sort((a, b) => (a.ref < b.ref ? -1 : 1)); // (a fixed order, so the swap goes between the same two faces)
}

/**
 * What the edges `refs` (body lines, one per edge as selected) can be rounded or bevelled with. Not ok when none can be (every one meets its round neighbour smoothly), with the words for the person.
 */
export function roundCapabilities(scene: Scene, refs: readonly Ref[]): RoundResult {
  const dropped = refs.filter((r) => meetsSmoothly(scene, r));
  if (dropped.length === refs.length) return { ok: false, why: refs.length === 1 ? "there is no corner to round or bevel there: the faces run into each other smoothly" : "there is no corner to round or bevel on those edges: the faces run into each other smoothly" };
  const edges = refs.filter((r) => !dropped.includes(r));
  const lines = edges.map((r) => scene.parts[r]).filter((p): p is Part => !!p);
  const limit = edgeLimit(scene, lines);
  const faces = roundFaces(scene, edges);
  const straight = lines.length > 0 && lines.every((l) => l.kind === "line" && !l.circle && l.a !== l.b);
  const rim = lines.length > 0 && lines.every((l) => l.kind === "line" && !!l.circle && l.a === l.b);
  // A rim the kernel has as two half circles (each the other's `twin`: the top of a cylinder as it is made now) is a rim as well when both halves are among the edges, which they are when one is clicked. It was
  // counted as neither straight nor a rim, so the bar offered no Fillet and no Chamfer and a chamfer could only be had by typing a minus (`in_2991` row 25; the owner, `in_3017`: "I had a fillet and chamfered
  // offered on cylinder rim last time I checked"). A size that changes round it stays with the rim of one closed edge (`vary`, `rimVary`): each half would be given its own start and end.
  const halves = lines.length > 0 && lines.every((l) => l.kind === "line" && !!l.circle && (l.a === l.b || (!!l.twin && edges.includes(l.twin))));
  return { ok: true, caps: { edges, dropped, vary: straight || rim, rimVary: rim, kinds: straight || rim || halves, ...(limit !== undefined ? { limit } : {}), faces, twoDistances: faces.length > 0, swap: faces.length > 1 } };
}
