// What a surface clearance makes of the view (`dec_clearance_tool`): the model is always drawn with its clearances in it, whatever is in hand, so it does not move under the pointer; the true faces (the
// reference) are what is edited, and the difference between the two is the ghost. Display only: no body is changed.
// Pure.
import type { Ref } from "../shared/ref.ts";
import type { Scene } from "../operation/scene.ts";
import type { Vec3 } from "../math/vec.ts";
import type { AppState } from "./control/state.ts";
import type { Gizmo } from "./gizmo.ts";
import { adjusted } from "./fitmesh.ts";
import { builtBodies, clearanceOf } from "./fits.ts";
import { autoOp, sizeShown, valueOf, type Op } from "./operations.ts";
import { scene as sceneOf } from "./session.ts";

interface Mesh { vertices: Float32Array; normals: Float32Array; triangles: Uint32Array }

const triangleKey = (at: (i: number) => number): string => { let k = ""; for (let i = 0; i < 9; i++) k += `${at(i)},`; return k; };

/** a triangle of a body as it is, and how far each of its corners goes */
interface Shifted { was: Vec3[]; by: Vec3[] }
/** how far from a face's triangles a point of its edge may lie (a curve sags between them), mm */
const ON_FACE = 0.1;

const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dotOf = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crossOf = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** the point of the triangle nearest to `p`, as the share of each of its corners */
function shares(p: Vec3, [a, b, c]: Vec3[]): [number, number, number] {
  const ab = minus(b!, a!), ac = minus(c!, a!), ap = minus(p, a!);
  const d1 = dotOf(ab, ap), d2 = dotOf(ac, ap);
  if (d1 <= 0 && d2 <= 0) return [1, 0, 0];
  const bp = minus(p, b!), d3 = dotOf(ab, bp), d4 = dotOf(ac, bp);
  if (d3 >= 0 && d4 <= d3) return [0, 1, 0];
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return [1 - v, v, 0]; }
  const cp = minus(p, c!), d5 = dotOf(ab, cp), d6 = dotOf(ac, cp);
  if (d6 >= 0 && d5 <= d6) return [0, 0, 1];
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return [1 - w, 0, w]; }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); return [0, 1 - w, w]; }
  const k = 1 / (va + vb + vc);
  return [1 - (vb + vc) * k, vb * k, vc * k];
}
/** where the clearances put a point of the body; itself when it is on nothing that moves */
function placed(p: Vec3, shifted: readonly Shifted[]): Vec3 {
  let near = ON_FACE, out = p;
  for (const s of shifted) {
    const w = shares(p, s.was);
    const q = [0, 1, 2].map((j) => w[0] * s.was[0]![j]! + w[1] * s.was[1]![j]! + w[2] * s.was[2]![j]!) as unknown as Vec3;
    const d = Math.hypot(...minus(p, q));
    if (d >= near) continue;
    near = d;
    out = [0, 1, 2].map((j) => p[j]! + w[0] * s.by[0]![j]! + w[1] * s.by[1]![j]! + w[2] * s.by[2]![j]!) as unknown as Vec3;
  }
  return out;
}
/** the centre and radius of the circle through three points */
function circleThrough(a: Vec3, b: Vec3, c: Vec3): { center: Vec3; radius: number } | null {
  const u = minus(b, a), v = minus(c, a), n = crossOf(u, v), l = dotOf(n, n);
  if (l < 1e-12) return null;
  const x = crossOf(n, u), y = crossOf(v, n);
  const center = [0, 1, 2].map((j) => a[j]! + (x[j]! * dotOf(v, v) + y[j]! * dotOf(u, u)) / (2 * l)) as unknown as Vec3;
  return { center, radius: Math.hypot(...minus(a, center)) };
}
/** The body's corners and edges go with its faces, so what is pointed at and lit is where it is seen. */
function moveEdges(parts: { -readonly [K in keyof Scene["parts"]]: Scene["parts"][K] }, shifted: readonly Shifted[]): void {
  const was = { ...parts };
  const differs = (a: Vec3, b: Vec3): boolean => Math.hypot(...minus(a, b)) > 1e-4;
  for (const p of Object.values(was)) {
    if (p.origin !== "body") continue;
    if (p.kind === "corner") {
      const at = placed(p.at, shifted);
      if (differs(at, p.at)) parts[p.ref] = { ...p, at };
    } else if (p.kind === "line") {
      const mid = p.mid && placed(p.mid, shifted), path = p.path?.map((q) => placed(q, shifted));
      let circle = p.circle;
      if (circle) {
        let three: Vec3[] | null = null;
        const [a, b] = [was[p.a], was[p.b]];
        if (p.a === p.b) { // (a whole rim: three points round it)
          const n = circle.normal, side = crossOf(n, Math.abs(n[2]) < 0.9 * Math.hypot(...n) ? [0, 0, 1] : [1, 0, 0]);
          const u = side.map((x) => (x / Math.hypot(...side)) * circle!.radius) as unknown as Vec3;
          const v = crossOf(n, u).map((x) => x / Math.hypot(...n)) as unknown as Vec3;
          three = [0, 1, 2].map((i) => [0, 1, 2].map((j) => circle!.center[j]! + u[j]! * Math.cos((i * 2 * Math.PI) / 3) + v[j]! * Math.sin((i * 2 * Math.PI) / 3)) as unknown as Vec3);
        } else if (p.mid && a?.kind === "corner" && b?.kind === "corner") three = [a.at, p.mid, b.at];
        const to = three?.map((q) => placed(q, shifted));
        const round = three && to && three.some((q, i) => differs(q, to[i]!)) ? circleThrough(to[0]!, to[1]!, to[2]!) : null;
        if (round) circle = { normal: circle.normal, ...round };
      }
      if (circle !== p.circle || (mid && differs(mid, p.mid!)) || path?.some((q, i) => differs(q, p.path![i]!))) parts[p.ref] = { ...p, ...(mid ? { mid } : {}), ...(path ? { path } : {}), ...(circle ? { circle } : {}) };
    }
  }
}

/** the faces that move, each with its triangles where the clearances put them */
const movedFaces = new WeakMap<Scene, { scene: Scene; places: Map<string, number[]> } | null>();
function moved(scene: Scene): { scene: Scene; places: Map<string, number[]> } | null {
  let out = movedFaces.get(scene);
  if (out !== undefined) return out;
  const parts = { ...scene.parts };
  const places = new Map<string, number[]>(); // (a triangle as it is, by its nine numbers, to the same one moved: the faces' triangles are copies of the drawn mesh's)
  const shifted: Shifted[] = [];
  if (scene.fits) for (const { surface, faces } of builtBodies(scene)) {
    const amounts = faces.map((f) => clearanceOf(scene, f));
    if (!amounts.some((a) => a !== 0)) continue;
    const at = adjusted(surface, amounts);
    for (let k = 0; k + 2 < surface.indices.length; k += 3) {
      const i = [0, 1, 2].map((j) => surface.indices[k + j]!);
      const was = i.map((v) => [0, 1, 2].map((j) => surface.positions[3 * v + j]!) as unknown as Vec3);
      const by = i.map((v, n) => [0, 1, 2].map((j) => at[3 * v + j]! - was[n]![j]!) as unknown as Vec3);
      if (by.some((d) => Math.hypot(...d) > 1e-4)) shifted.push({ was, by });
    }
    faces.forEach((f, i) => {
      const { start, count } = surface.faces[i]!;
      const mesh: number[] = [];
      for (let k = start; k < start + count; k++) { const v = surface.indices[k]!; mesh.push(at[3 * v]!, at[3 * v + 1]!, at[3 * v + 2]!); }
      const was = f.mesh!;
      let changed = false;
      for (let t = 0; t * 9 < mesh.length; t++) {
        const to = mesh.slice(9 * t, 9 * t + 9);
        if (!to.some((x, j) => Math.abs(x - was[9 * t + j]!) > 1e-4)) continue;
        places.set(triangleKey((j) => Math.fround(was[9 * t + j]!)), to);
        changed = true;
      }
      if (changed) parts[f.ref] = { ...f, mesh };
    });
  }
  if (shifted.length) moveEdges(parts, shifted);
  out = places.size ? { scene: { ...scene, parts }, places } : null;
  movedFaces.set(scene, out);
  return out;
}

/** The scene whose faces stand where the clearances put them: what is drawn and pointed at while nothing is in hand. */
export const sceneWithClearances = (scene: Scene): Scene => moved(scene)?.scene ?? scene;
/** The scene a click or a hover is asked of: what is seen there. The names are the true faces', so what is picked is the reference. */
export const pickedScene = (s: AppState): Scene => sceneWithClearances(sceneOf(s.session));

const movedMeshes = new WeakMap<Mesh, { scenes: readonly Scene[]; mesh: Mesh }>();
/**
 * The body's mesh with its clearances in it (the sharp edges are found again for it). `scenes`: those whose faces the mesh may be made of (the model, and the picture of an operation under way, which
 * draws the body as it was or as it will be).
 */
export function meshWithClearances<M extends Mesh>(scenes: readonly Scene[], mesh: M): M {
  const kept = movedMeshes.get(mesh);
  if (kept && kept.scenes.length === scenes.length && kept.scenes.every((x, i) => x === scenes[i])) return kept.mesh as M;
  const maps = [...new Set(scenes)].flatMap((x) => moved(x)?.places ?? []);
  if (!maps.length) return mesh;
  const vertices = new Float32Array(mesh.vertices);
  const t = mesh.triangles;
  for (let k = 0; k + 2 < t.length; k += 3) {
    const key = triangleKey((j) => mesh.vertices[3 * t[k + Math.floor(j / 3)]! + (j % 3)]!);
    let at: number[] | undefined;
    for (const places of maps) if ((at = places.get(key))) break;
    if (at) for (let j = 0; j < 9; j++) vertices[3 * t[k + Math.floor(j / 3)]! + (j % 3)] = at[j]!;
  }
  const out: Mesh & { sharp?: unknown; sharpDeg?: unknown } = { ...mesh, vertices };
  delete out.sharp;
  delete out.sharpDeg;
  movedMeshes.set(mesh, { scenes, mesh: out });
  return out as M;
}

/** The face selected with a clearance, whose pull arrow is up: where its true surface and its clearance are pointed at, and the size the clearance surface has (in mm). Null otherwise. */
export function faceWithClearance(scene: Scene, selection: readonly Ref[], op: Op | null, gizmo: Gizmo | null): { reference: Vec3; clearance: Vec3; size: number; face: readonly number[] } | null {
  if (op?.kind !== "pushpull" || op.parts.length !== 1 || selection.length !== 1 || selection[0] !== op.parts[0]) return null;
  const face = scene.parts[selection[0]!];
  const amount = face && face.kind === "plane" ? clearanceOf(scene, face) : 0;
  const [from, to] = gizmo?.handles[0]?.points ?? [];
  if (!amount || !from || !to) return null;
  const length = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) || 1;
  const out = [0, 1, 2].map((i) => from[i]! + ((to[i]! - from[i]!) / length) * amount) as unknown as Vec3;
  const drawn = sceneWithClearances(scene).parts[selection[0]!];
  return { face: drawn?.kind === "plane" ? drawn.mesh ?? [] : [], reference: from, clearance: out, size: sizeShown({ ...op, value: (valueOf(op) ?? 0) + amount, typed: "" }) ?? amount };
}

/** how far to the side of the pull arrow the clearance's arrow stands, and the least that is worth moving, px */
const ASIDE = 90, ASIDE_LEAST = 30;
/**
 * The point of the clearance surface its own arrow touches: to the side of the pull arrow (which lies along `n` through `at`), so the two do not lie on each other when the clearance surface is on the
 * arrow's side. `face`: that surface's triangles; `page`: where a point is on the screen. `at` itself when the surface has no room to either side.
 */
export function asideOf(at: Vec3, n: Vec3, face: readonly number[], page: (p: Vec3) => [number, number] | null): Vec3 {
  const side = crossOf(n, Math.abs(n[2]) < 0.9 * Math.hypot(...n) ? [0, 0, 1] : [1, 0, 0]);
  const u = side.map((x) => x / (Math.hypot(...side) || 1)) as unknown as Vec3;
  const w = crossOf(n, u), v = w.map((x) => x / (Math.hypot(...w) || 1)) as unknown as Vec3; // (u, v: along the surface at the point)
  const plus = (a: Vec3, b: Vec3, k: number): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const o = page(at), a = page(plus(at, u, 1)), b = page(plus(at, v, 1)), m = page(plus(at, n, 1 / (Math.hypot(...n) || 1)));
  if (!o || !a || !b || !m) return at;
  const ax = a[0] - o[0], ay = a[1] - o[1], bx = b[0] - o[0], by = b[1] - o[1];
  const l = Math.hypot(m[0] - o[0], m[1] - o[1]);
  const across: [number, number] = l > 1e-6 ? [-(m[1] - o[1]) / l, (m[0] - o[0]) / l] : [1, 0]; // (on the screen, square to the arrow)
  const det = ax * by - ay * bx;
  if (Math.abs(det) < 1e-6) return at; // (the surface seen edge on)
  const ku = (across[0] * by - across[1] * bx) / det, kv = (ax * across[1] - ay * across[0]) / det; // (the way along the surface that goes one pixel across)
  let best = at, far = ASIDE_LEAST;
  for (const sign of [1, -1]) {
    const want = plus(plus(at, u, sign * ASIDE * ku), v, sign * ASIDE * kv);
    let near = Infinity, on: Vec3 | null = null; // (the point of the surface nearest to the one wanted)
    for (let i = 0; i + 8 < face.length; i += 9) {
      const t = [0, 3, 6].map((k) => [face[i + k]!, face[i + k + 1]!, face[i + k + 2]!] as unknown as Vec3);
      const s = shares(want, t);
      const q = [0, 1, 2].map((j) => s[0] * t[0]![j]! + s[1] * t[1]![j]! + s[2] * t[2]![j]!) as unknown as Vec3;
      const d = Math.hypot(...minus(want, q));
      if (d < near) { near = d; on = q; }
    }
    const p = on && page(on);
    const gone = p ? Math.abs((p[0] - o[0]) * across[0] + (p[1] - o[1]) * across[1]) : 0;
    if (gone > far) { far = gone; best = on!; }
  }
  return best;
}

/**
 * In the clearance tool: the picked face the arrow is on, with its size as it is and with its clearance (in mm), and where the two are. `scene`: with the pull under way; `gizmo`: the tool's arrow, which
 * stands on the clearance surface. Null with no clearance on it, or a face with no size.
 */
export function toolSizes(scene: Scene, selection: readonly Ref[], gizmo: Gizmo | null): { reference: Vec3; clearance: Vec3; original: number; size: number; face: readonly number[] } | null {
  const ref = selection.find((r) => { const p = scene.parts[r]; return p?.kind === "plane" && p.origin === "body"; });
  const face = ref && scene.parts[ref];
  const amount = face && face.kind === "plane" ? clearanceOf(scene, face) : 0;
  const [from, to] = gizmo?.handles[0]?.points ?? [];
  if (!ref || !amount || !from || !to) return null;
  const op = autoOp(scene, [ref]);
  if (op?.kind !== "pushpull") return null;
  const original = sizeShown({ ...op, typed: "" }), size = sizeShown({ ...op, value: (valueOf(op) ?? 0) + amount, typed: "" });
  if (original === null || size === null) return null;
  const length = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) || 1;
  const reference = [0, 1, 2].map((i) => from[i]! - ((to[i]! - from[i]!) / length) * amount) as unknown as Vec3;
  const drawn = sceneWithClearances(scene).parts[ref];
  return { reference, clearance: from, original, size, face: drawn?.kind === "plane" ? drawn.mesh ?? [] : [] };
}
