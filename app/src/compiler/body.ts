// Parts of the body, derived from the kernel result (never saved): corners, lines and flat faces as ordinary parts with origin "body" (always references).
// Names carry the position (`dec_stable_references`, phase 2 builds the position form first): a part is found again after a rebuild if it is still where it was.
//   b/body/v@x,y,z                 a corner          b/body/e@ax,ay,az~bx,by,bz~mx,my,mz   a line (end, end, a point halfway)
//   b/body/f@nx,ny,nz,d            a flat face as a plane you can draw on (unit normal and offset n . p = d)
import type { Ref } from "../shared/ref.ts";
import { bodyRef } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { cross, normalize } from "../math/vec.ts";
import type { Part, Plane } from "../operation/part.ts";
import { normalOfPlane } from "../operation/part.ts";
import { exactStored } from "../operation/exactside.ts";
import type { KernelResult, KernelEdge } from "./kernel/adapter.ts";
import { wallPlace, sidesSaid, edgeSidesSaid } from "./kernel/splitfaces.mjs";
import { sectionFaces, axesOf, sheetCuts } from "../operation/cutface.ts";
/** The sections of a kernel answer are for these sheets (to the digit the graph carried). */
const sameSheets = (a: readonly { at: readonly number[]; n: readonly number[]; bodies?: readonly string[] }[] | undefined, b: readonly { at: readonly number[]; n: readonly number[]; bodies?: readonly string[] }[]): boolean => !!a && a.length === b.length && a.every((s, i) => s.at.every((v, k) => v === b[i]!.at[k]) && s.n.every((v, k) => v === b[i]!.n[k]) && JSON.stringify(s.bodies ?? null) === JSON.stringify(b[i]!.bodies ?? null)); // (the bodies a sheet cuts are part of what the sections were made for, `in_2816`)
import type { Sheet } from "../operation/cutface.ts";
import type { GearShape } from "../operation/gearshape.ts";
import { reducedGearBodies, keepsGearFace, keepsGearEdge } from "./gearfeature.ts";

const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
const key = (p: readonly number[]) => p.map((v) => String(r4(v) + 0)).join(",");

/**
 * How near a round face the kernel named must be to a round wall about a tilted axis to be that wall (the kernel hands the wall's numbers out rounded: its axis direction to six places, a point of its axis, its
 * radius to four, its box to three): `along`, the two directions (their product against 1); `radius`, in mm, as for a wall along a world axis; `place`, in mm, the named face's axis point off the wall's axis line and
 * its surface point outside the wall's box or beyond the wall's ends along its axis (read from the wall's triangles).
 */
/** How far (mm) the box of the triangles shown may differ from the box of the face they show, and be the same face. */
const SAME_BOX = 0.1;
const TILTED_WALL = { along: 1e-5, radius: 1e-4, place: 1e-3 } as const;

/** The whole body as one part (a single body for now). */
export const BODY_OBJECT: Ref = bodyRef("body", "o");
export const cornerName = (p: Vec3): Ref => bodyRef("body", `v@${key(p)}`);
const edgeName = (a: Vec3, b: Vec3, m: Vec3): Ref => bodyRef("body", `e@${key(a)}~${key(b)}~${key(m)}`);
const cylName = (c: { axis: number; center: Vec3; radius: number; lo: number; hi: number }): Ref => bodyRef("body", `c@${key([c.axis, ...c.center, c.radius, c.lo, c.hi])}`);
export const faceName = (n: Vec3, d: number, at?: Vec3): Ref => bodyRef("body", `f@${key([...n, d])}${at ? `~${key(at)}` : ""}`);

/** The points of a curved edge (flat x, y, z of segments, as the kernel meshes them) from one end to the other, thinned to a few dozen: what is drawn of the edge to pick and to light, `Line.path`. */
function pathOf(flat: ArrayLike<number>, a: Vec3, b: Vec3): Vec3[] {
  const pts: Vec3[] = [];
  for (let i = 0; i + 2 < flat.length; i += 3) {
    const p: Vec3 = [flat[i]!, flat[i + 1]!, flat[i + 2]!];
    const q = pts[pts.length - 1];
    if (!q || Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) + Math.abs(q[2] - p[2]) > 1e-6) pts.push(p); // (segments share their ends: each point once)
  }
  const d = (p: Vec3, q: Vec3) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  if (pts.length > 1 && d(pts[0]!, b) < d(pts[0]!, a)) pts.reverse(); // (from a to b)
  const keep = 48;
  if (pts.length <= keep) return pts;
  return Array.from({ length: keep }, (_, i) => pts[Math.round((i * (pts.length - 1)) / (keep - 1))]!);
}
export { decodeEdge } from "../operation/edgeref.ts"; // (read from a name alone: it is in the operation layer so that layer can use it too)

/** The unit normal and offset of a flat face of the body, read from its name alone. */
export function decodeFace(r: Ref): { n: Vec3; d: number } | null {
  const m = /^b\/body\/f@([^,]+),([^,]+),([^,]+),([^~]+)(?:~.*)?$/.exec(r);
  return m ? { n: [Number(m[1]), Number(m[2]), Number(m[3])], d: Number(m[4]) } : null;
}

/** `gears`: the gear bodies the scene makes (`dec_gear_feature`): a body that is wholly a gear has only the parts a person would pick (its two faces, its bore, the whole body), not a face and edges for every arc of every tooth. */
export function bodyParts(result: KernelResult, sheets: Sheet[] = [], gears: GearShape[] = []): Part[] {
  const out: Part[] = [];
  const base = { origin: "body" as const, plane: null, movable: false };
  const corners = new Set<string>();
  // where each corner is, as the kernel has it: the name goes by the rounded place (a ten-thousandth), the corner is where it is, so a sketch snapped to it meets the surface and does not stand up to 5e-5 off it (`in_2242`)
  const exactAt = new Map<Ref, Vec3>();
  for (const e of result.edges ?? []) { if (e.ax) exactAt.set(cornerName(e.a as Vec3), e.ax as Vec3); if (e.bx) exactAt.set(cornerName(e.b as Vec3), e.bx as Vec3); }
  const corner = (p: Vec3, body?: number) => {
    const ref = cornerName(p);
    if (!corners.has(ref)) {
      corners.add(ref);
      out.push({ ...base, ref, kind: "corner", at: exactAt.get(ref) ?? p, ...(body !== undefined && body >= 0 ? { of: bodyPart(body) } : {}) });
    }
    return ref;
  };
  // the bodies: one (the whole object, selected by the third click), or one for each solid that stands alone (`dec_independent_bodies`): a single body is always `BODY_OBJECT`, several are named by the step that made each
  const bodies = result.bodies ?? [];
  const many = bodies.length > 1;
  const bodyPart = (i: number): Ref => (many ? bodyRef(bodies[i]!.id, "o") : BODY_OBJECT);
  if (result.mesh) {
    if (many) bodies.forEach((b, i) => out.push({ ...base, ref: bodyPart(i), kind: "body", id: b.id, volume: b.volume, bbox: { min: b.min as Vec3, max: b.max as Vec3 } }));
    else out.push({ ...base, ref: BODY_OBJECT, kind: "body", ...(bodies[0] ? { id: bodies[0].id, volume: bodies[0].volume } : {}), ...(result.bbox ? { bbox: { min: result.bbox.min as Vec3, max: result.bbox.max as Vec3 } } : {}) });
  }
  const reduced = reducedGearBodies(result, gears); // (body index -> its gear, for the bodies that are only a gear)
  (result.vertices ?? []).forEach((v, i) => { if (reduced.has(many ? result.vertexBodies?.[i] ?? 0 : 0)) return; corner(v, many ? result.vertexBodies?.[i] : undefined); }); // (a corner of one of several bodies says which; a gear's teeth have none: the corners of the edges it keeps are made with them)
  // a rim that the kernel made of two half circles: each half knows the other, so picking one picks both
  // (two arcs of one circle that do not meet at both ends, such as the tips of two teeth, are not halves of a rim)
  const ends = new Map<Ref, string>();
  const halves = new Map<string, Ref[]>();
  const circleKey = (c: NonNullable<KernelEdge["circle"]>) => `${c.center.map((v) => Math.round(v * 100)).join(",")}|${Math.round(c.radius * 100)}|${c.normal.map((v) => Math.abs(Math.round(v * 100))).join(",")}`;
  for (const e of result.edges ?? []) if (e.circle && e.a.some((v, i) => v !== e.b[i])) { const n = edgeName(e.a, e.b, e.mid); ends.set(n, [e.a, e.b].map((p) => p.map((v) => Math.round(v * 1e3)).join(",")).sort().join("|")); halves.set(circleKey(e.circle), [...(halves.get(circleKey(e.circle)) ?? []), n]); }
  // the lasting name the kernel gave an edge between two flat faces, found by its ends and middle (`dec_stable_reference_mechanism`)
  const at6 = (p: ArrayLike<number>) => [0, 1, 2].map((i) => Math.round(p[i]! * 1e4)).join(",");
  const edgeKey = (a: ArrayLike<number>, b: ArrayLike<number>, m: ArrayLike<number>) => `${[at6(a), at6(b)].sort().join("~")}~${at6(m)}`;
  // (of two bodies in the same place each has an edge there, with a name of its own: the part carries the last, as it did, and the others beside it, `stableOthers`, `in_2803`)
  const namesAt = new Map<string, string[]>();
  for (const e of result.edgeNames ?? []) { const k = edgeKey(e.a, e.b, e.mid); namesAt.set(k, [...(namesAt.get(k) ?? []), e.name]); }
  // (the other names each name answers to, `stableAlso`: a file may hold one of them, a rank name from before the face or edge had a name of its own)
  const alsoOf = new Map<string, string[]>();
  for (const q of [...(result.faceNames ?? []), ...(result.edgeNames ?? [])]) if (q.also?.length) alsoOf.set(q.name, q.also);
  const also = (name: string): { stableAlso?: string[] } => (alsoOf.has(name) ? { stableAlso: alsoOf.get(name)! } : {});
  // (the ops that had divided each face, `dec_split_face_both_pieces`: kept by a step picked on it)
  const dividedBy = new Map<string, string[]>();
  for (const q of result.faceNames ?? []) if (q.split?.length) dividedBy.set(q.name, [...new Set([...(dividedBy.get(q.name) ?? []), ...q.split.map((e) => e[1])])]);
  const cutsOf = (...names: string[]): { cuts?: string[] } => { const all = [...new Set(names.flatMap((n) => dividedBy.get(n) ?? []))]; return all.length ? { cuts: all } : {}; };
  // (how many pieces a ranked name's line is in: a step picked on one keeps it, so that a later change of the number is seen, `passedOn`)
  const pieces = new Map<string, number>();
  for (const q of result.edgeNames ?? []) if (/#\d+$/.test(q.name)) { const base = q.name.replace(/#\d+$/, ""); pieces.set(base, (pieces.get(base) ?? 0) + 1); }
  const ranksOf = (name: string): { ranked?: number } => (/#\d+$/.test(name) ? { ranked: pieces.get(name.replace(/#\d+$/, ""))! } : {});
  /** of a flat face that is one of several pieces: what bounds it (`sidesSaid`) */
  const sidesOfName = sidesSaid(result.faceNames, result.edgeNames);
  const sideOf = (name: string): { beside?: string } => { const s = sidesOfName(name); return s ? { beside: s } : {}; };
  /** of a round wall that is one of several pieces: its place among them along the axis (`wallPlace`) */
  const nthOf = (name: string): { nth?: string } => { const p = wallPlace(result.faceNames, name); return p && p.list.length > 1 ? { nth: `${p.at}/${p.list.length}` } : {}; };
  /** of a line beside a piece of a divided face: what bounds the pieces (`edgeSidesSaid`) */
  const sidesOfEdge = edgeSidesSaid(result.faceNames, result.edgeNames);
  const stableEdge = (k: string): { beside?: string; ranked?: number; stable?: string; stableOthers?: string[]; stableAlso?: string[]; cuts?: string[] } => { const all = namesAt.get(k); if (!all?.length) return {}; const stable = all[all.length - 1]!; const rest = [...new Set(all)].filter((x) => x !== stable); return { stable, ...ranksOf(stable), ...also(stable), ...cutsOf(...stable.replace(/#\d+$/, "").split("|")), ...(rest.length ? { stableOthers: rest } : {}), ...(sidesOfEdge(stable) ? { beside: sidesOfEdge(stable)! } : {}) }; };
  for (const e of result.edges ?? []) {
    const gear = reduced.get(e.body ?? 0);
    if (gear && !keepsGearEdge(e, gear)) continue;
    const straight = e.type === "LINE";
    const name = edgeName(e.a, e.b, e.mid);
    const pair = e.circle ? halves.get(circleKey(e.circle)) : undefined;
    const twin = pair && pair.length === 2 && ends.get(pair[0]!) === ends.get(pair[1]!) ? pair.find((r) => r !== name) : undefined;
    out.push({ ...base, ref: name, kind: "line", ...stableEdge(edgeKey(e.a, e.b, e.mid)), a: corner(e.a), b: corner(e.b), ...(straight ? {} : { mid: (e.mx ?? e.mid) as Vec3 }), ...(!straight && !e.circle ? { path: pathOf(e.pts, e.a as Vec3, e.b as Vec3) } : {}), ...(e.circle ? { circle: e.circle as { center: Vec3; normal: Vec3; radius: number; exact?: { center: Vec3; radius: number; seam?: Vec3[] } } } : {}), ...(twin ? { twin } : {}), ...(e.sides ? { sides: e.sides as { n: Vec3; plane: boolean; cyl?: { o: Vec3; d: Vec3; r: number } }[] } : {}), ...(e.smooth !== undefined ? { smooth: e.smooth } : {}), ...(many && e.body !== undefined ? { of: bodyPart(e.body) } : {}) });
  }
  const flats: { n: Vec3; d: number; dx: number; u: Vec3; v: Vec3; mesh: number[]; body?: number; stable?: string; stableOthers?: string[]; stableAlso?: string[]; cuts?: string[]; beside?: string; joins?: string[]; kernelPlane?: { n: Vec3; d: number } }[] = [];
  /**
   * The lasting name the kernel gave the flat face on this plane whose middle is nearest the middle of the triangles shown (`dec_stable_reference_mechanism`), and beside it (`stableOthers`, `in_2803`) the names
   * of the other faces that have their middle in the same place (to the digit a part's name is written with, `key`): of two bodies in the same place each has a face there, with a name of its own.
   */
  const joinsOf = (name: string): { joins?: string[] } => { const j = (result.faceNames ?? []).find((q) => q.name === name)?.joins; return j?.length ? { joins: j } : {}; };
  const stableOf = (n: Vec3, d: number, mesh: number[], body?: string): { joins?: string[]; stable?: string; stableOthers?: string[]; stableAlso?: string[]; cuts?: string[]; beside?: string; kernelPlane?: { n: Vec3; d: number } } => {
    const names = result.faceNames;
    if (!names?.length || !mesh.length) return {};
    let x = 0, y = 0, z = 0; const k = mesh.length / 3;
    for (let i = 0; i < mesh.length; i += 3) { x += mesh[i]!; y += mesh[i + 1]!; z += mesh[i + 2]!; }
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < mesh.length; i += 3) for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j]!, mesh[i + j]!); hi[j] = Math.max(hi[j]!, mesh[i + j]!); }
    const on = names.filter((q) => !q.kind && q.n[0] * n[0] + q.n[1] * n[1] + q.n[2] * n[2] >= 1 - 1e-6 && Math.abs(q.n[0] * q.c[0] + q.n[1] * q.c[1] + q.n[2] * q.c[2] - d) <= 1e-3);
    // (the face is named from the names of its own body's faces: another body's face on the same plane can have its middle nearer)
    const own = body === undefined ? [] : on.filter((q) => q.body === body);
    // The name whose face's own box is most like the box of the triangles shown, then the one whose point is nearest their middle: by the middle first, a face with a pin standing in it took the pin's name, and
    // a ring its island's (`in_3041`). The triangles of a curved outline fall a little inside its box, `SAME_BOX`.
    let best: (typeof on)[number] | undefined, gap = Infinity, bestLike = Infinity;
    for (const q of own.length ? own : on) {
      const g = Math.hypot(q.c[0] - x / k, q.c[1] - y / k, q.c[2] - z / k);
      const like = q.lo && q.hi ? Math.max(...[0, 1, 2].flatMap((j) => [Math.abs(q.lo![j]! - lo[j]!), Math.abs(q.hi![j]! - hi[j]!)])) : Infinity;
      if (like < bestLike - SAME_BOX || (like <= bestLike + SAME_BOX && g < gap)) { gap = g; bestLike = Math.min(like, bestLike); best = q; }
    }
    if (!best) return {};
    const at = key(best.c), stable = best.name;
    const rest = [...new Set(on.filter((q) => q.name !== stable && key(q.c) === at).map((q) => q.name))];
    // (with the name comes the plane as the kernel has it: the face's own numbers here are rounded for its name and its triangles are single precision, so a size read off them is a millionth out, `Plane.kernelPlane`)
    const bn: Vec3 = [best.n[0]!, best.n[1]!, best.n[2]!];
    return { stable, ...also(stable), ...cutsOf(stable), ...sideOf(stable), ...joinsOf(stable), ...(rest.length ? { stableOthers: rest } : {}), kernelPlane: { n: bn, d: bn[0] * best.c[0]! + bn[1] * best.c[1]! + bn[2] * best.c[2]! } };
  };
  // (a pin that fills a hole of its own size has its wall where the hole's is: each takes the name of its own body's face, or neither would have one)
  const ofOwnBody = <T extends { body?: string }>(body: number | undefined, named: T[]): T[] => { const id = body === undefined ? undefined : result.bodies?.[body]?.id, own = named.filter((q) => q.body === id); return id !== undefined && own.length ? own : named; };
  const teeth = new Map<number, { gear: GearShape; mesh: number[] }>();
  for (const f of result.faces ?? []) {
    const gear = reduced.get((f.body as number | undefined) ?? 0);
    if (gear && !keepsGearFace(f, gear, result.mesh)) { // a tooth's face, a flank, a worm's thread: no part of its own (a gear has thousands), but its triangles go into one part for the whole surface of the teeth, so that a click on them picks the body (`in_1129`)
      const m = result.mesh, key0 = (f.body as number | undefined) ?? 0;
      if (m) { const into = teeth.get(key0) ?? { gear, mesh: [] as number[] }; for (const r of (f.ranges as { start: number; count: number }[] | undefined) ?? [{ start: f.start, count: f.count }]) for (let i = r.start; i < r.start + r.count; i++) { const ix = m.triangles[i]!; into.mesh.push(m.vertices[ix * 3]!, m.vertices[ix * 3 + 1]!, m.vertices[ix * 3 + 2]!); } teeth.set(key0, into); }
      continue;
    }
    if (f.type === "cyl") {
      // a full round face along a world axis: a part you can select and push / pull (its radius changes)
      const axis = f.axis as 0 | 1 | 2;
      const center = (f.center as Vec3).map((v, i) => (i === axis ? (f.lo as number) : v)) as unknown as Vec3;
      const e = [0, 1, 2].filter((i) => i !== axis);
      const dirs = e.map((i) => [0, 0, 0].map((_, k) => (k === i ? 1 : 0)) as unknown as Vec3);
      const mesh: number[] = [];
      const m = result.mesh;
      if (m) for (const r of (f.ranges as { start: number; count: number }[] | undefined) ?? [{ start: f.start, count: f.count }]) for (let i = r.start; i < r.start + r.count; i++) { const ix = m.triangles[i]!; mesh.push(m.vertices[ix * 3]!, m.vertices[ix * 3 + 1]!, m.vertices[ix * 3 + 2]!); }
      const ex = f.exact as { center: Vec3; radius: number } | undefined;
      const curved = { axis, center, radius: f.radius as number, lo: f.lo as number, hi: f.hi as number, convex: f.convex !== false, ...(ex ? { exact: { center: ex.center.map((v, i) => (i === axis ? (f.lo as number) : v)) as unknown as Vec3, radius: ex.radius } } : {}) };
      // its lasting name (`dec_stable_reference_mechanism`, `in_1978`): the round face the kernel named on this axis with this radius, a point of which lies between the wall's two ends
      const named = ofOwnBody(f.body as number | undefined, (result.faceNames ?? []).filter((q) => q.kind === "cyl" && q.o && Math.abs(Math.abs(q.n[axis]!) - 1) < 1e-6 && Math.abs((q.r ?? -1) - curved.radius) < 1e-4 && e.every((i) => Math.abs(q.o![i]! - center[i]!) < 1e-4) && q.c[axis]! > curved.lo - 1e-4 && q.c[axis]! < curved.hi + 1e-4));
      const noRank = (n: string): string => n.replace(/#\d+$/, "");
      // (one round face; or the halves a kernel makes of a whole round wall, `side:<id>` and `side:<id>#1`, which are one wall and stand where the same numbers say: the first is its name. Two of another kind that fit, the pieces of a wall split by a step: neither is taken)
      const stable = named.length === 1 ? named[0]!.name : named.length > 1 && named.every((q) => noRank(q.name) === noRank(named[0]!.name)) ? named.map((q) => q.name).sort()[0] : undefined;
      out.push({ ...base, ref: cylName(curved), kind: "plane", at: center, u: dirs[0]!, v: dirs[1]!, curved, ...(stable ? { stable, ...also(stable), ...cutsOf(stable), ...nthOf(stable) } : {}), ...(mesh.length ? { mesh } : {}), ...(many && f.body !== undefined ? { of: bodyPart(f.body as number) } : {}) });
      continue;
    }
    if (f.type === "surf") {
      // any other curved face (a cone, a sphere, a fillet, a turned post): a part to select and look at, named by its surface and where it lies
      const lo = f.lo as Vec3;
      const hi = f.hi as Vec3;
      const mesh: number[] = [];
      const m = result.mesh;
      if (m) for (const r of (f.ranges as { start: number; count: number }[] | undefined) ?? [{ start: f.start, count: f.count }]) for (let i = r.start; i < r.start + r.count; i++) { const ix = m.triangles[i]!; mesh.push(m.vertices[ix * 3]!, m.vertices[ix * 3 + 1]!, m.vertices[ix * 3 + 2]!); } // (a round surface the kernel keeps in pieces is one face, `in_1948`)
      const mid: Vec3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
      // The lasting name of a round wall about a tilted axis (`dec_stable_reference_mechanism`, `in_2977`: a body that was turned keeps the names of its faces, so a pull of its wall is found by the name and not by
      // where the wall stood): the round face the kernel named on this axis line with this radius, a point of which lies in the wall's box and, as for a wall along a world axis, between the wall's two ends along
      // the axis (after review: the boxes of two pieces of one tilted wall, one above the other with a groove between, overlap, so by the box alone each piece had the other's name too; the ends are read from
      // the corners of the wall's own triangles, which lie on its rims). One face, or the halves of one wall, as for a wall along a world axis.
      const tilt = f.surface === "CYLINDRE" && typeof f.radius === "number" ? (f.axisOf as { center: Vec3; dir?: Vec3; axis?: number } | undefined) : undefined;
      let stable: string | undefined;
      // (a round about an axis along the world's: named too when it is the round of a fillet or chamfer, `x_<step>:round:...`, so that the step that made it is found by the name and not by the size, which two rounds of one size share, `in_3047`, item 12)
      const axisWorld = tilt && !tilt.dir && typeof tilt.axis === "number" ? ([0, 1, 2].map((i) => (i === tilt.axis ? 1 : 0)) as unknown as Vec3) : undefined;
      const along = tilt?.dir ?? axisWorld;
      if (tilt && along) {
        const d = along, r = f.radius as number;
        const offLine = (q: readonly number[]): number => { const o = [q[0]! - tilt.center[0], q[1]! - tilt.center[1], q[2]! - tilt.center[2]]; const t = o[0]! * d[0] + o[1]! * d[1] + o[2]! * d[2]; return Math.hypot(o[0]! - t * d[0], o[1]! - t * d[1], o[2]! - t * d[2]); };
        let [from, to] = [Infinity, -Infinity];
        for (let i = 0; i + 2 < mesh.length; i += 3) { const t = mesh[i]! * d[0] + mesh[i + 1]! * d[1] + mesh[i + 2]! * d[2]; if (t < from) from = t; if (t > to) to = t; }
        const between = (q: readonly number[]): boolean => { if (!(from <= to)) return true; const t = q[0]! * d[0] + q[1]! * d[1] + q[2]! * d[2]; return t > from - TILTED_WALL.place && t < to + TILTED_WALL.place; }; // (no triangles to read the ends from: the box alone, as before)
        const named = ofOwnBody(f.body, (result.faceNames ?? []).filter((q) => q.kind === "cyl" && q.o && Math.abs(Math.abs(q.n[0]! * d[0] + q.n[1]! * d[1] + q.n[2]! * d[2]) - 1) < TILTED_WALL.along && Math.abs((q.r ?? -1) - r) < TILTED_WALL.radius && offLine(q.o) < TILTED_WALL.place && [0, 1, 2].every((i) => q.c[i]! > lo[i]! - TILTED_WALL.place && q.c[i]! < hi[i]! + TILTED_WALL.place) && between(q.c)));
        const noRank = (n: string): string => n.replace(/#\d+$/, "");
        stable = named.length === 1 ? named[0]!.name : named.length > 1 && named.every((q) => noRank(q.name) === noRank(named[0]!.name)) ? named.map((q) => q.name).sort()[0] : undefined;
        if (axisWorld && stable && !/^x_s_\d+:round:/.test(stable)) stable = undefined; // (a plain wall along a world axis is a post or a hole of a sketch, found by its circle as before)
      }
      // (for a clearance's group, `dec_clearance_tool`: a cone, a round or another curved face the above did not name takes the names the kernel has for what lies in its box. Kept apart from `stable`, which steps go by)
      const inBox = (q: readonly number[] | undefined): boolean => !!q && [0, 1, 2].every((i) => q[i]! > lo[i]! - 0.01 && q[i]! < hi[i]! + 0.01);
      const fitNames = stable ? [] : ofOwnBody(f.body, (result.faceNames ?? []).filter((q) => (q.kind === "surf" ? q.type === f.surface && inBox(q.lo) && inBox(q.hi) : q.kind === "cyl" && f.surface === "CYLINDRE" && typeof f.radius === "number" && Math.abs((q.r ?? -1) - f.radius) < 1e-3 && inBox(q.c)))).map((q) => q.name).sort();
      out.push({ ...base, ...(fitNames.length ? { fitNames } : {}), ref: bodyRef("body", `s@${String(f.surface)},${key([...lo, ...hi])}`), kind: "plane", at: mid, u: [1, 0, 0], v: [0, 1, 0], rounded: String(f.surface), ...(stable ? { stable, ...also(stable), ...cutsOf(stable), ...nthOf(stable) } : {}), ...(typeof f.radius === "number" ? { radius: f.radius } : {}), ...(f.centre ? { sphere: f.centre as Vec3 } : {}), ...(f.cone ? { cone: f.cone as { apex: Vec3; axis: Vec3; semi: number } } : {}), ...(f.axisOf ? { round: f.axisOf as { axis: 0 | 1 | 2; center: Vec3; convex: boolean; dir?: Vec3 } } : {}), ...(mesh.length ? { mesh } : {}), ...(many && f.body !== undefined ? { of: bodyPart(f.body) } : {}) });
      continue;
    }
    if (!f.n || f.d === undefined) continue;
    const n = f.n as Vec3;
    // the plane's first axis: along the world X on floors and ceilings, along the world Z-cross-normal on walls (so a face reads like the world plane it is parallel to)
    const u: Vec3 = Math.abs(n[2]) > 0.9 ? normalize([1 - n[0] * n[0], -n[0] * n[1], -n[0] * n[2]]) : normalize(cross([0, 0, 1], n));
    const v = cross(n, u);
    const mesh: number[] = [];
    const m = result.mesh;
    if (m) {
      // the triangles of this face (start and count are ranges into the index list)
      for (let i = f.start; i < f.start + f.count; i++) {
        const ix = m.triangles[i]!;
        mesh.push(m.vertices[ix * 3]!, m.vertices[ix * 3 + 1]!, m.vertices[ix * 3 + 2]!);
      }
    }
    flats.push({ n, d: f.d, dx: f.dx ?? f.d, u, v, mesh, ...stableOf(n, f.d, mesh, f.body === undefined ? undefined : result.bodies?.[f.body]?.id), ...(many && f.body !== undefined ? { body: f.body } : {}) });
  }
  for (const [bi, tt] of teeth) { // the teeth of a gear as one face (its surface that no other face of the gear is): named by its centre and radius
    if (!tt.mesh.length) continue;
    const g = tt.gear;
    out.push({ ...base, ref: bodyRef("body", `t@${key([...g.centre, g.radius, bi])}`), kind: "plane", at: g.centre, u: [1, 0, 0], v: [0, 1, 0], rounded: "teeth", mesh: tt.mesh, ...(many ? { of: bodyPart(bi) } : {}) });
  }
  // two separate faces in one plane (a block's end cut in two by a hole) must not share a name, or one hides the other: the ones that share are named by where they are as well
  const same = new Map<string, number>();
  for (const f of flats) same.set(faceName(f.n, f.d), (same.get(faceName(f.n, f.d)) ?? 0) + 1);
  for (const f of flats) {
    let ref = faceName(f.n, f.d);
    if ((same.get(ref) ?? 0) > 1 && f.mesh.length) {
      const k = f.mesh.length / 3;
      let [x, y, z] = [0, 0, 0];
      for (let i = 0; i < f.mesh.length; i += 3) { x += f.mesh[i]!; y += f.mesh[i + 1]!; z += f.mesh[i + 2]!; }
      ref = faceName(f.n, f.d, [x / k, y / k, z / k]);
    }
    out.push({ ...base, ref, kind: "plane", at: [f.n[0] * f.dx, f.n[1] * f.dx, f.n[2] * f.dx], u: f.u, v: f.v, ...(f.stable ? { stable: f.stable } : {}), ...(f.stableAlso ? { stableAlso: f.stableAlso } : {}), ...(f.cuts ? { cuts: f.cuts } : {}), ...(f.beside ? { beside: f.beside } : {}), ...(f.joins ? { joins: f.joins } : {}), ...(f.stableOthers ? { stableOthers: f.stableOthers } : {}), ...(f.kernelPlane ? { kernelPlane: f.kernelPlane } : {}), ...(f.mesh.length ? { mesh: f.mesh } : {}), ...(f.body !== undefined ? { of: bodyPart(f.body) } : {}) });
  }
  // where a sheet that is cutting passes through the body the cut is a face too, with its edges and corners (`in_681`): named by where they are, like the rest
  if (sheets.length && result.mesh) {
    const lines = new Set(out.filter((p) => p.kind === "line").map((p) => p.ref));
    // with several bodies each is cut on its own (only its own triangles), and its parts say which body they belong to
    const triangles = (i: number | null): ArrayLike<number> => {
      if (i === null) return result.mesh!.triangles;
      const keep: number[] = [];
      for (const f of result.faces ?? []) if (f.body === i) for (const r of (f.ranges as { start: number; count: number }[] | undefined) ?? [{ start: f.start, count: f.count }]) for (let k = r.start; k < r.start + r.count; k++) keep.push(result.mesh!.triangles[k]!);
      return keep;
    };
    for (const body of many ? bodies.map((_, i) => i) : [null]) {
      const mesh = { vertices: result.mesh.vertices, triangles: triangles(body) };
      const of = body === null ? {} : { of: bodyPart(body) };
      const mine = sheets.filter((h) => sheetCuts(h, bodies[body ?? 0]?.id)); // (only the sheets that cut this body, `in_2816`: the kernel's sections for it are of these, in this order)
      mine.forEach((sheet, i) => {
        const exact = sameSheets(result.sectionSheets, sheets) ? result.sections?.[body ?? 0]?.[i] : undefined; // (the kernel's cut of the solid itself, `in_2240`; the mesh's only where it has none)
        for (const f of exact ?? sectionFaces(mesh, sheet, mine.filter((_, j) => j !== i))) {
          const k = f.mesh.length / 3;
          const mid: Vec3 = [0, 1, 2].map((a) => { let t = 0; for (let j = 0; j < f.mesh.length; j += 3) t += f.mesh[j + a]!; return t / k; }) as unknown as Vec3;
          const [u, v] = axesOf(f.n);
          const planeRef = faceName(f.n, f.d, mid);
          const planePart = { ...base, ref: planeRef, kind: "plane" as const, at: [f.n[0] * f.d, f.n[1] * f.d, f.n[2] * f.d] as Vec3, u, v, mesh: f.mesh, cap: true, ...of };
          out.push(planePart as unknown as Part);
          // the edges of the cut: straight sides, and arcs where the cut goes round a curved face (a circle is two half arcs that know each other, as the kernel's rims are)
          const names = f.edges.map((e) => edgeName(e.a, e.b, e.arc ? e.arc.mid : ([(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2, (e.a[2] + e.b[2]) / 2] as Vec3)));
          // the curves that are not arcs: one part for each (the exact ellipse, drawn through its points), and its chords say they are pieces of it, `dec_exact_curve_edges`
          const curveRefs = (f.curves ?? []).map((c) => edgeName(c.a, c.b, c.mid));
          // (a curve the sketch can hold exactly, `dec_sketch_exact_curve`: one side with the curve's numbers in the terms of its chord, on the cut's plane, and no chords of it; any other keeps its chords)
          const exactOf = (f.curves ?? []).map((c) => exactStored(c.curve, c.a, c.b, normalOfPlane(planePart as unknown as Plane)));
          (f.curves ?? []).forEach((c, j) => {
            if (lines.has(curveRefs[j]!)) return;
            lines.add(curveRefs[j]!);
            out.push({ ...base, ref: curveRefs[j]!, kind: "line", cut: true, a: corner(c.a, body ?? undefined), b: corner(c.b, body ?? undefined), mid: c.mid, path: c.path, curve: c.curve, ...(exactOf[j] ? { exact: exactOf[j]!, plane: planeRef } : {}), ...(c.twin !== undefined ? { twin: curveRefs[c.twin]! } : {}), ...of });
          });
          const twinOf: number[] = [];
          let open: number | null = null; // (the halves of a circle come two by two)
          f.edges.forEach((e, j) => { if (!e.half) return; if (open === null) open = j; else { twinOf[open] = j; twinOf[j] = open; open = null; } });
          f.edges.forEach((e, j) => {
            const name = names[j]!;
            if (lines.has(name)) return;
            if (e.curve !== undefined && exactOf[e.curve]) return; // (a chord of a curve that is one exact side)
            lines.add(name);
            const twin = e.half ? names[twinOf[j]!] : undefined;
            out.push({ ...base, ref: name, kind: "line", cut: true, a: corner(e.a, body ?? undefined), b: corner(e.b, body ?? undefined), ...(e.arc ? { mid: e.arc.mid, circle: { center: e.arc.center, normal: e.arc.normal, radius: e.arc.radius } } : {}), ...(twin ? { twin } : {}), ...(e.curve !== undefined ? { piece: curveRefs[e.curve]! } : {}), ...of });
          });
        }
      });
    }
  }
  return out;
}
