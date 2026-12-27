// A carving on a flat face of an exact body (`dec_mesh_bodies`, stage 5; tried in `prototypes/carved-box`). The History step keeps the face's lasting name, the face the pattern is counted from and the pattern; the
// carving is made on triangles from the body as all the exact steps leave it, so the body under it stays exact and can still be pushed, pulled and drilled. It stops at raised walls.
import type { CrossSection, Manifold } from "../../../../vendor/manifold/manifold.js";
import type { KernelFace, KernelOp, KernelResult, Vec } from "../adapter.ts";
import { meshLibrary } from "./lib.ts";
import { solidFrom, type Surfaces } from "./solid.ts";
import { clayed, onSurface, type Box } from "./clay.ts";
import type { ClayMove } from "../../../math/claymove.ts";
import { rounded } from "../../../math/rounded.ts";
import { faceFrame } from "../../../math/sculptface.ts";
import { unpackShells } from "../../meshkeep.ts";
import { trimmed } from "./molding.ts";

interface FaceRef { n: number[]; d: number; name?: string }
export type Pattern = "flutes" | "ribs" | "dimples" | "diamonds" | "picture";

const dot = (a: number[], b: number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const sub = (a: number[], b: number[]): number[] => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!];
const cross = (a: number[], b: number[]): number[] => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
const unit = (a: number[]): number[] => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
const rangesOf = (f: KernelFace): { start: number; count: number }[] => (f.ranges as { start: number; count: number }[] | undefined) ?? [{ start: f.start, count: f.count }];

/** The plane a named face has now, and the name it goes by: by its lasting name (every piece the app's record says it was divided into answers to it), else by where it was. */
function planeNow(r: KernelResult, ref: FaceRef, body: string | null): { n: number[]; d: number; body?: string } | null {
  const named = ref.name ? (r.faceNames ?? []).filter((q) => !q.kind && (q.name === ref.name || q.also?.includes(ref.name!) || q.split?.some(([face]) => face === ref.name)) && (body === null || q.body === undefined || q.body === body)) : [];
  if (named.length) return { n: named[0]!.n, d: dot(named[0]!.n, named[0]!.c), body: named[0]!.body };
  const f = (r.faces ?? []).find((q) => q.n && q.d !== undefined && dot(q.n, ref.n) > 1 - 1e-6 && Math.abs(q.d - ref.d) < 1e-3);
  return f ? { n: f.n!, d: f.d!, body: r.bodies?.[(f.body as number | undefined) ?? 0]?.id } : null;
}

/** The id of the body a carving is on, or null when its face is gone. */
export function carvedBody(r: KernelResult, op: KernelOp): string | null {
  if (!r.bodies?.length) return null;
  if (op.type === "molding" || (op.type === "sculpt" && !op.ref)) return r.bodies.length === 1 ? r.bodies[0]!.id : r.bodies.find((b) => b.id === op.body)?.id ?? null; // (clay and trim name their body, not a face)
  const at = planeNow(r, op.ref as FaceRef, null);
  if (!at) return null;
  return r.bodies.length === 1 ? r.bodies[0]!.id : at.body ?? null;
}

/** How deep the pattern goes at (u, v) on the face, from 0 to `depth`. */
function depthFunction(op: KernelOp, start: number, pitch: number, size: { u0: number; u1: number; v0: number; v1: number }, turned: boolean): (u: number, v: number) => number {
  const depth = Number(op.depth), width = Number(op.width);
  const round = (t: number): number => (Math.abs(t) < width / 2 ? depth * Math.sqrt(1 - (2 * t / width) ** 2) : 0);
  const bay = (x: number): number => (((x % pitch) + pitch) % pitch) - pitch / 2; // from the middle of its bay
  switch (op.pattern as Pattern) {
    case "ribs": return (_u, v) => round(bay(v - size.v0));
    case "dimples": return (u, v) => round(Math.hypot(bay(u - start), bay(v - size.v0)));
    case "diamonds": {
      const groove = (t: number): number => depth * Math.max(0, 1 - Math.abs(t) / (width / 2));
      return (u, v) => Math.max(groove(bay((u - start + v - size.v0) / Math.SQRT2)), groove(bay((u - start - v + size.v0) / Math.SQRT2)));
    }
    case "picture": {
      // (turned the right way up where the up of the face would point down)
      // ("w,h:base64": grey levels, dark is deep; laid over the whole face)
      const [head, body] = String(op.picture ?? "").split(":");
      const [w, h] = head!.split(",").map(Number) as [number, number];
      const grey = atob(body ?? "");
      if (!(w > 1 && h > 1) || grey.length !== w * h) throw new Error("the picture kept in this carving is damaged");
      const at = (i: number, j: number): number => grey.charCodeAt(Math.min(h - 1, Math.max(0, j)) * w + Math.min(w - 1, Math.max(0, i)));
      return (pu, pv) => {
        const u = turned ? size.u0 + size.u1 - pu : pu, v = turned ? size.v0 + size.v1 - pv : pv;
        const x = ((u - size.u0) / (size.u1 - size.u0)) * (w - 1), y = (1 - (v - size.v0) / (size.v1 - size.v0)) * (h - 1);
        const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j;
        const value = (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
        return depth * (1 - value / 255);
      };
    }
    default: return (u) => round(bay(u - start)); // flutes
  }
}

/** The pattern as a solid to take away, in the face's own numbers: x along the face, y into the body, z up the face. */
function patternSolid(deep: (u: number, v: number) => number, box: { u0: number; u1: number; v0: number; v1: number }, step: number, over: number, op: string, surfaces: Surfaces): Manifold {
  const nx = Math.ceil((box.u1 - box.u0 + 2 * over) / step), nz = Math.ceil((box.v1 - box.v0 + 2 * over) / step);
  const X = (i: number): number => box.u0 - over + ((box.u1 - box.u0 + 2 * over) * i) / nx;
  const Z = (k: number): number => box.v0 - over + ((box.v1 - box.v0 + 2 * over) * k) / nz;
  const n = (nx + 1) * (nz + 1), verts = new Float32Array(n * 6), tris: number[] = [];
  const at = (i: number, k: number, under: boolean): number => k * (nx + 1) + i + (under ? n : 0);
  for (let k = 0; k <= nz; k++) for (let i = 0; i <= nx; i++) {
    const d = deep(X(i), Z(k));
    verts.set([X(i), -over, Z(k)], at(i, k, false) * 3);
    verts.set([X(i), d > 0 ? d : -0.001, Z(k)], at(i, k, true) * 3); // (where nothing is carved the tool stands just off the face)
  }
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) for (const under of [false, true]) {
    const a = at(i, k, under), b = at(i + 1, k, under), c = at(i + 1, k + 1, under), d = at(i, k + 1, under);
    if (under) tris.push(a, c, b, a, d, c); else tris.push(a, b, c, a, c, d);
  }
  const wall = (p: number, q: number): void => { tris.push(p, q + n, p + n, p, q, q + n); };
  for (let i = 0; i < nx; i++) { wall(at(i + 1, 0, false), at(i, 0, false)); wall(at(i, nz, false), at(i + 1, nz, false)); }
  for (let k = 0; k < nz; k++) { wall(at(0, k, false), at(0, k + 1, false)); wall(at(nx, k + 1, false), at(nx, k, false)); }
  return solidFrom({ vertices: verts, triangles: tris }, { kind: "mesh", op }, surfaces);
}

/**
 * The outline the carving may fill, in the face's own (u, v): the face, and `over` past each edge where the body falls away. Where the body goes on outward (a raised wall) it stops at the edge.
 */
function reach(body: Manifold, onFace: (a: number[], b: number[], c: number[]) => boolean, to2: (p: number[]) => [number, number], n: number[], over: number): CrossSection {
  const { CrossSection } = meshLibrary();
  const m = body.getMesh(), np = m.numProp;
  const P = (i: number): number[] => [0, 1, 2].map((j) => m.vertProperties[i * np + j]!);
  const tris: [number, number][][] = [];
  const edges = new Map<string, { mine: boolean; a: number[]; b: number[]; third: number[] }[]>();
  for (let t = 0; t < m.triVerts.length / 3; t++) {
    const ix = [0, 1, 2].map((k) => m.triVerts[t * 3 + k]!), pts = ix.map(P), mine = onFace(pts[0]!, pts[1]!, pts[2]!);
    if (mine) tris.push(pts.map(to2));
    for (let k = 0; k < 3; k++) {
      const key = [ix[k]!, ix[(k + 1) % 3]!].sort((a, b) => a - b).join("-");
      let list = edges.get(key);
      if (!list) edges.set(key, (list = []));
      list.push({ mine, a: pts[k]!, b: pts[(k + 1) % 3]!, third: pts[(k + 2) % 3]! });
    }
  }
  const area = (q: [number, number][]): number => (q[1]![0] - q[0]![0]) * (q[2]![1] - q[0]![1]) - (q[1]![1] - q[0]![1]) * (q[2]![0] - q[0]![0]);
  const face = CrossSection.ofPolygons(tris.map((q) => (area(q) < 0 ? [...q].reverse() : q)), "NonZero");
  const walls: [number, number][][] = [];
  for (const sides of edges.values()) {
    const mine = sides.find((s) => s.mine), other = sides.find((s) => !s.mine);
    if (!mine || !other || dot(sub(other.third, mine.a), n) < 1e-4) continue; // (not an edge of the face, or the body falls away there)
    const a = to2(mine.a), b = to2(mine.b), len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 1e-6) continue;
    const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    let out = [d[1]!, -d[0]!];
    const c = to2(mine.third);
    if ((c[0] - a[0]) * out[0]! + (c[1] - a[1]) * out[1]! > 0) out = [-out[0]!, -out[1]!];
    const at = (p: [number, number], along: number, away: number): [number, number] => [p[0] + d[0]! * along + out[0]! * away, p[1] + d[1]! * along + out[1]! * away];
    const strip = [at(a, -over, 0), at(b, over, 0), at(b, over, 2 * over), at(a, -over, 2 * over)];
    walls.push(area(strip) < 0 ? strip.reverse() : strip);
  }
  let grown = face.offset(over, "Miter");
  if (walls.length) grown = grown.subtract(CrossSection.ofPolygons(walls, "NonZero"));
  return grown.add(face);
}

/** Where the sheet of a sculpted face stands: its plane and the lowest u and v of the face's outline, which the kept sheet is measured from. */
export interface SculptedFace { n: number[]; d: number; u0: number; v0: number }

/** A slab over a sculpted sheet: `top` and `bottom` give each corner's height over the face. */
function slab(sheet: { vertices: ArrayLike<number>; triangles: ArrayLike<number> }, at: { u0: number; v0: number }, top: (h: number) => number, bottom: (h: number) => number, op: string, surfaces: Surfaces): Manifold {
  const n = sheet.vertices.length / 3, verts: number[] = [], tris: number[] = [];
  for (const height of [top, bottom]) for (let i = 0; i < n; i++) verts.push(sheet.vertices[3 * i]! + at.u0, sheet.vertices[3 * i + 1]! + at.v0, height(sheet.vertices[3 * i + 2]!));
  const edges = new Set<string>();
  for (let t = 0; t < sheet.triangles.length; t += 3) {
    const [a, b, c] = [sheet.triangles[t]!, sheet.triangles[t + 1]!, sheet.triangles[t + 2]!];
    tris.push(a, b, c, a + n, c + n, b + n);
    edges.add(`${a},${b}`).add(`${b},${c}`).add(`${c},${a}`);
  }
  for (const e of edges) {
    const [a, b] = e.split(",").map(Number) as [number, number];
    if (!edges.has(`${b},${a}`)) tris.push(a, a + n, b + n, a, b + n, b);
  }
  return solidFrom({ vertices: verts, triangles: tris }, { kind: "mesh", op, own: true }, surfaces);
}

/** One body of an exact answer with its carvings taken out of it, and its sculpted faces put on. Each exact face keeps its record, so it is still picked, pushed and pulled; the carved surface is a face of its own. Throws, saying why, for a carving that no longer fits. */
export function carved(r: KernelResult, index: number, ops: readonly KernelOp[], surfaces: Surfaces, failed: (op: string, why: string) => void, sculpted?: Record<string, SculptedFace>): Manifold {
  const id = r.bodies![index]!.id;
  const tris: number[] = [], ids: number[] = [], records: KernelFace[] = [];
  for (const f of r.faces ?? []) {
    if (r.bodies!.length > 1 && (f.body ?? 0) !== index) continue;
    for (const g of rangesOf(f)) for (let i = g.start; i < g.start + g.count; i += 3) { tris.push(r.mesh!.triangles[i]!, r.mesh!.triangles[i + 1]!, r.mesh!.triangles[i + 2]!); ids.push(records.length); }
    records.push(f);
  }
  let body = solidFrom({ vertices: r.mesh!.vertices, triangles: tris }, { kind: "tool", op: id, records }, surfaces, ids);
  const done: number[][] = []; // (planes already sculpted)
  for (const op of ops) {
    try {
      if (op.type === "molding") {
        const next = trimmed(body, op, surfaces);
        body.delete();
        body = next;
        continue;
      }
      if (op.type === "sculpt" && !op.ref) {
        const b = r.bodies![index]!;
        body = clayed(body, String(op.data), op.id, surfaces, op.was as Box | undefined, { min: b.min, max: b.max } as Box, op.moves as ClayMove[] | undefined);
        continue;
      }
      const face = planeNow(r, op.ref as FaceRef, id);
      if (!face) throw new Error(op.type === "sculpt" ? "the face this sculpting is on is gone" : "the face this carving is on is gone");
      if (done.some((p) => dot(p, face.n) > 1 - 1e-6 && Math.abs(p[3]! - face.d) < 1e-3)) throw new Error("this face is sculpted: a face takes one sculpting and no carving after it");
      if (op.type === "sculpt") {
        const f = faceFrame(face.n, face.d);
        const onFace = (p: number[]): boolean => Math.abs(dot(p, f.n) - face.d) < 1e-3;
        const m = body.getMesh();
        const P = (i: number): number[] => [0, 1, 2].map((j) => m.vertProperties[i * m.numProp + j]!);
        const outline: [number, number][][] = [];
        for (let t = 0; t < m.triVerts.length; t += 3) {
          const [a, b, c] = [0, 1, 2].map((k) => P(m.triVerts[t + k]!)) as [number[], number[], number[]];
          if (!(onFace(a) && onFace(b) && onFace(c) && dot(unit(cross(sub(b, a), sub(c, a))), f.n) > 0.999)) continue;
          outline.push([a, b, c].map((p) => [dot(sub(p, f.origin), f.u), dot(sub(p, f.origin), f.v)] as [number, number]));
        }
        if (!outline.length) throw new Error("the face this sculpting is on is gone");
        const at = { u0: Math.min(...outline.flatMap((q) => q.map((p) => p[0]))), v0: Math.min(...outline.flatMap((q) => q.map((p) => p[1]))) };
        const kept = unpackShells(String(op.data))?.[0];
        if (!kept) throw new Error("the sculpted face in this step is damaged");
        const sheet = rounded(kept.vertices, kept.triangles); // (what was brushed is kept; its curves are what goes on the body)
        let low = 0, high = 0;
        for (let i = 2; i < sheet.vertices.length; i += 3) { low = Math.min(low, sheet.vertices[i]!); high = Math.max(high, sheet.vertices[i]!); }
        const { CrossSection } = meshLibrary();
        const shape = CrossSection.ofPolygons(outline, "NonZero"), deep = Math.max(high, -low) + 1;
        const prism = shape.extrude(2 * deep).translate([0, 0, -deep]);
        const stand = (tool: Manifold): Manifold => tool.transform([f.u[0], f.u[1], f.u[2], 0, f.v[0], f.v[1], f.v[2], 0, f.n[0], f.n[1], f.n[2], 0, f.origin[0], f.origin[1], f.origin[2], 1]);
        // (where nothing was brushed, the tools stay a hair off the face, so the exact face is what is seen. Where the face was dented, the adding tool keeps under the dent: left at the face it
        // laid a skin over every dent of a face that also had a raised place)
        for (const [used, way, top, bottom] of [
          [low < -1e-6, "cut", () => 0.002, (h: number) => (h < -1e-6 ? h : 0.001)],
          [high > 1e-6, "add", (h: number) => (h > 1e-6 ? h : h - 0.0005), (h: number) => Math.min(h, 0) - 0.001],
        ] as const) {
          if (!used) continue;
          const whole = slab(sheet, at, top, bottom, op.id, surfaces), clipped = whole.intersect(prism), tool = stand(clipped);
          const next = way === "cut" ? body.subtract(tool) : body.add(tool);
          for (const s of [whole, clipped, tool, body]) s.delete();
          body = next;
        }
        shape.delete(); prism.delete();
        done.push([...face.n, face.d]);
        if (sculpted) sculpted[op.id] = { n: [...f.n], d: face.d, ...at };
        continue;
      }
      const from = op.from ? planeNow(r, op.from as FaceRef, id) : null;
      if (op.from && !from) throw new Error("the face the pattern is counted from is gone");
      const n = unit(face.n);
      const side = from ? from.n : Math.abs(n[0]!) < 0.9 ? [-1, 0, 0] : [0, -1, 0]; // (with no side face, a fixed way across)
      const flat = sub(side, n.map((x) => x * dot(side, n)));
      if (Math.hypot(...flat) < 0.1) throw new Error("the face the pattern is counted from no longer meets the carved one at an angle");
      const u = unit(flat).map((x) => -x), v = cross(n, u);
      const origin = n.map((x) => x * face.d);
      const to2 = (p: number[]): [number, number] => [dot(sub(p, origin), u), dot(sub(p, origin), v)];
      const onPlane = (p: number[]): boolean => Math.abs(dot(p, n) - face.d) < 1e-3;
      const mine = (a: number[], b: number[], c: number[]): boolean => onPlane(a) && onPlane(b) && onPlane(c) && dot(unit(cross(sub(b, a), sub(c, a))), n) > 0.999;
      const m = body.getMesh();
      const P = (i: number): number[] => [0, 1, 2].map((j) => m.vertProperties[i * m.numProp + j]!);
      let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
      for (let t = 0; t < m.triVerts.length; t += 3) {
        const pts = [0, 1, 2].map((k) => P(m.triVerts[t + k]!));
        if (!mine(pts[0]!, pts[1]!, pts[2]!)) continue;
        for (const [a, b] of pts.map(to2)) { u0 = Math.min(u0, a); u1 = Math.max(u1, a); v0 = Math.min(v0, b); v1 = Math.max(v1, b); }
      }
      if (!(u1 > u0 && v1 > v0)) throw new Error("the face this carving is on is gone");
      const width = Number(op.width), depth = Number(op.depth);
      let pitch = Number(op.pitch);
      if (!(pitch > 0 && width > 0 && depth > 0)) throw new Error("the pitch, width and depth of a carving are all more than nothing");
      if (op.pattern !== "picture" && (u1 - u0 < width || v1 - v0 < Math.min(width, 1))) throw new Error("the face is too small for this pattern");
      // where the pattern starts: at the face it is counted from, at the same place in space, or so that a whole number fits across
      let start = from ? (from.d - dot(from.n, origin)) / dot(from.n, u) : (u0 + u1 - pitch) / 2; // (where the two faces meet; else a bay lies in the middle)
      if (op.follow === "space") start = -dot(origin, u);
      if (op.follow === "respace") { pitch = (u1 - u0) / Math.max(1, Math.floor((u1 - u0) / pitch)); start = u0; }
      const over = 3 + depth;
      const size = { u0, u1, v0, v1 };
      const step = Math.max(Math.min(pitch, width * 2) / 24, Math.sqrt(((u1 - u0 + 2 * over) * (v1 - v0 + 2 * over)) / 60000), 0.1);
      const pattern = patternSolid(depthFunction(op, start, pitch, size, v[2]! < -0.5), size, step, over, op.id, surfaces);
      const prism = reach(body, mine, to2, n, over).extrude(over + depth * 2);
      // (the outline lies in (u, v) and is pulled along z: stood up so that z runs into the body)
      const stood = prism.rotate([90, 0, 0]), placed = stood.translate([0, depth * 2, 0]);
      const bounded = pattern.intersect(placed);
      const tool = bounded.transform([u[0]!, u[1]!, u[2]!, 0, -n[0]!, -n[1]!, -n[2]!, 0, v[0]!, v[1]!, v[2]!, 0, origin[0]!, origin[1]!, origin[2]!, 1]);
      const next = body.subtract(tool);
      for (const s of [pattern, prism, stood, placed, bounded, tool, body]) s.delete();
      body = next;
    } catch (e) {
      failed(op.id, e instanceof Error ? e.message : String(e));
    }
  }
  return body;
}

/** The exact edges and corners of a carved body that are still there: those not on a carved face. A sculpted face keeps all of its own: the brushes never move its rim, so they are picked, chamfered and filleted as before. */
export function offCarving(r: KernelResult, index: number, ops: readonly KernelOp[], made?: Manifold): { edges: NonNullable<KernelResult["edges"]>; vertices: Vec[] } {
  const there = made && ops.some((op) => op.type === "sculpt" || op.type === "molding") ? onSurface(made) : null;
  const planes = ops.filter((op) => op.type === "carve").flatMap((op) => { const f = planeNow(r, op.ref as FaceRef, r.bodies![index]!.id); return f ? [f] : []; });
  const clear = (p: ArrayLike<number>): boolean => planes.every((f) => Math.abs(p[0]! * f.n[0]! + p[1]! * f.n[1]! + p[2]! * f.n[2]! - f.d) > 1e-3);
  const one = r.bodies!.length === 1;
  // (a trim covers the corners of the edges next to the one it follows: those are still picked while their middle is bare, so the trim can go on along them)
  const byMiddle = !ops.some((op) => op.type === "sculpt");
  const edges = (r.edges ?? []).filter((e) => (one || (e.body ?? 0) === index) && (clear(e.a) || clear(e.b) || clear(e.mid)) && (!there || (byMiddle ? there(e.mid) : [e.a, e.mid, e.b].every(there))));
  const end = (p: ArrayLike<number>): boolean => byMiddle && edges.some((e) => [e.a, e.b].some((q) => Math.hypot(q[0]! - p[0]!, q[1]! - p[1]!, q[2]! - p[2]!) < 1e-4));
  return {
    edges,
    vertices: (r.vertices ?? []).filter((p, k) => (one || (r.vertexBodies?.[k] ?? 0) === index) && clear(p) && (!there || there(p) || end(p))),
  };
}
