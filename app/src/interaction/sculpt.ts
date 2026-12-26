// Sculpting (`dec_sculpt`): a flat face of an exact body, or a whole body. The face's triangles, or the body's, are taken into a mesh the brushes work on, stroke by stroke, and Done keeps the result in a History step `sculpt`.
// A sculpted face is put back on the exact body like a carving; a sculpted whole body is a mesh body from then on.
import type { Command } from "../operation/commands.ts";
import type { Scene } from "../operation/scene.ts";
import { bumpCounter, nextId } from "../operation/scene.ts";
import type { Ref } from "../shared/ref.ts";
import { DAB_SPACING, beginStroke, buffers, dab, endStroke, pick, sculptMesh, undoStroke, MAX_SCULPT_TRIANGLES, type Brush, type Detail, type Point, type SculptMesh, type Stroke } from "../math/sculptmesh.ts";
import { rounded } from "../math/rounded.ts";
import { faceFrame, fromFace, toFace, type FaceFrame } from "../math/sculptface.ts";
import { packShells, unpackShells } from "./enginefiles.ts";

export const SCULPT_ID = "tool:sculpt";
export type { Brush, Detail, Point };
export { DAB_SPACING };

/** What of a kernel's answer is read here. */
interface Answer {
  mesh?: { vertices: ArrayLike<number>; normals: ArrayLike<number>; triangles: ArrayLike<number> } | null;
  faces?: readonly { start: number; count: number; body?: unknown; ranges?: unknown; n?: ArrayLike<number>; d?: number; surface?: unknown; op?: unknown }[] | null;
  bodies?: readonly { id: string }[] | null;
  sculpted?: Record<string, { n: number[]; d: number; u0: number; v0: number }>;
}

interface Plane { n: number[]; d: number; name?: string }
export type Target =
  | { ok: true; body: string; face?: Plane; step?: string }
  | { ok: false; why: string };

const same = (a: Plane, b: Plane): boolean => a.n[0]! * b.n[0]! + a.n[1]! * b.n[1]! + a.n[2]! * b.n[2]! > 1 - 1e-6 && Math.abs(a.d - b.d) < 1e-3;
const faceText = (f: Plane): string => [...f.n, f.d, f.name ?? ""].join(",");
const faceOf = (t: unknown): Plane => { const [x, y, z, d, name] = String(t ?? "").split(","); return { n: [Number(x), Number(y), Number(z)], d: Number(d), ...(name ? { name } : {}) }; };

/** The name the kernel has for a step's operation (`compiler/graph.ts`). */
const opOf = (step: string): string => `x_${step}`;

/** What is sculpted: the selected flat face; a selected body as a whole; a selected sculpted surface again. */
export function sculptTarget(s: Scene, selection: readonly Ref[], answer: Answer | null | undefined): Target {
  const bodies = Object.values(s.parts).flatMap((p) => (p.kind === "body" && p.id ? [{ ref: p.ref, id: p.id }] : []));
  if (!bodies.length) return { ok: false, why: "make or import a body first" };
  const isMesh = (body: string): boolean => {
    const index = answer?.bodies?.findIndex((b) => b.id === body) ?? -1;
    const faces = (answer?.faces ?? []).filter((f) => (f.body ?? 0) === index);
    return index >= 0 && faces.length > 0 && faces.every((f) => f.surface !== undefined);
  };
  const sculptedSteps = (body: string) => s.steps.filter((t) => t.type === "sculpt" && t.params.face && t.params.body === body);
  for (const r of selection) {
    const p = s.parts[r];
    if (!p) continue;
    if (p.kind === "body") { const b = bodies.find((x) => x.ref === p.ref); if (b) return { ok: true, body: b.id }; continue; }
    if (p.origin !== "body") continue;
    // (with one body its faces carry no name of it)
    const b = bodies.length === 1 ? bodies[0] : bodies.find((x) => x.ref === p.of);
    if (!b) continue;
    if (p.kind === "plane" && p.origin === "body" && p.kernelPlane) {
      const face: Plane = { n: [...p.kernelPlane.n], d: p.kernelPlane.d, ...(p.stable ? { name: p.stable } : {}) };
      // (by where the sculpted face stands now, else by its name or where it stood: the face may have been pushed since)
      const had = sculptedSteps(b.id).find((t) => { const was = faceOf(t.params.face), now = answer?.sculpted?.[opOf(t.id)]; return (!!now && same(now, face)) || (!!face.name && was.name === face.name) || same(was, face); });
      return { ok: true, body: b.id, face, ...(had ? { step: had.id } : {}) };
    }
    const again = sculptedSteps(b.id).at(-1);
    if (again) return { ok: true, body: b.id, face: faceOf(again.params.face), step: again.id };
    return isMesh(b.id) ? { ok: true, body: b.id } : { ok: false, why: "select a flat face, or the whole body" };
  }
  return bodies.length === 1 && isMesh(bodies[0]!.id) ? { ok: true, body: bodies[0]!.id } : { ok: false, why: "select a flat face, or the whole body" };
}

export interface Shape { vertices: Float32Array; normals: Float32Array; triangles: Uint32Array }

export interface Sculpting {
  /** what is not brushed (the body's other faces): drawn beside the mesh */
  readonly still: Shape | null;
  /** half the largest length of what is brushed: the brush's sizes follow it */
  readonly half: number;
  buffers(): Shape;
  pick(eye: Point, dir: Point): Point | null;
  stroke(): void;
  dab(brush: Brush, at: Point, radius: number, strength: number, detail: Detail, mirror: boolean): void;
  /** the stroke is over; whether it changed anything */
  end(): boolean;
  /** the stroke being made is given up */
  abort(): void;
  undo(): boolean;
  canUndo(): boolean;
  changed(): boolean;
  count(): { triangles: number; most: number; full: boolean };
  /** the step to make or change, or null when nothing was sculpted */
  command(s: Scene): Command | null;
}

export function sculpting(s: Scene, answer: Answer | null | undefined, target: Target & { ok: true }): Sculpting | null {
  const index = answer?.bodies?.findIndex((b) => b.id === target.body) ?? -1;
  if (!answer?.mesh || index < 0) return null;
  const all = answer.mesh;
  const trisOf = (f: NonNullable<Answer["faces"]>[number]): number[] => {
    const out: number[] = [];
    for (const g of (f.ranges as { start: number; count: number }[] | undefined) ?? [{ start: f.start, count: f.count }]) for (let i = g.start; i < g.start + g.count; i++) out.push(all.triangles[i]!);
    return out;
  };
  const mine = (answer.faces ?? []).filter((f) => answer.bodies!.length === 1 || (f.body ?? 0) === index);

  let mesh: SculptMesh, frame: FaceFrame | null = null, at = { u0: 0, v0: 0 };
  const kept: number[] = [];
  if (!target.face) {
    mesh = sculptMesh(all.vertices, mine.flatMap(trisOf));
  } else {
    // the plane as it is now (the face may have been pushed since it was sculpted)
    const was = target.step ? answer.sculpted?.[opOf(target.step)] : undefined;
    if (target.step && !was) return null;
    const plane = was ?? target.face;
    frame = faceFrame(plane.n, plane.d);
    const flat: number[] = [];
    for (const f of mine) {
      if (target.step && f.op === opOf(target.step)) continue;
      if (f.n && f.d !== undefined && same({ n: [f.n[0]!, f.n[1]!, f.n[2]!], d: f.d }, plane)) flat.push(...trisOf(f));
      else kept.push(...trisOf(f));
    }
    if (was) {
      at = was;
      const step = s.steps.find((t) => t.id === target.step);
      const sheet = step ? unpackShells(String(step.params.data))?.[0] : null;
      if (!sheet) return null;
      const world: number[] = [];
      for (let i = 0; i < sheet.vertices.length; i += 3) world.push(...fromFace(frame, sheet.vertices[i]! + at.u0, sheet.vertices[i + 1]! + at.v0, sheet.vertices[i + 2]!));
      mesh = sculptMesh(world, sheet.triangles);
    } else {
      mesh = sculptMesh(all.vertices, flat);
      const local = flat.map((i) => toFace(frame!, [all.vertices[3 * i]!, all.vertices[3 * i + 1]!, all.vertices[3 * i + 2]!]));
      at = { u0: Math.min(...local.map((p) => p[0])), v0: Math.min(...local.map((p) => p[1])) };
    }
    mesh.up = frame.n;
  }
  if (!mesh.live) return null;

  const first = buffers(mesh).vertices;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < first.length; i++) { const k = i % 3; lo[k] = Math.min(lo[k]!, first[i]!); hi[k] = Math.max(hi[k]!, first[i]!); }
  const centre = [0, 1, 2].map((k) => (lo[k]! + hi[k]!) / 2) as Point;
  // (mirrored left to right: of a face, along its own u; of a body, along x)
  const across: Point = frame ? frame.u : [1, 0, 0];
  const strokes: Stroke[] = [];
  let changed = 0;
  const end = (): boolean => { const j = endStroke(mesh); if (!j || !j.P.size) return false; strokes.push(j); if (strokes.length > 50) strokes.shift(); changed++; return true; };
  return {
    still: frame ? { vertices: Float32Array.from(all.vertices), normals: Float32Array.from(all.normals), triangles: Uint32Array.from(kept) } : null,
    half: Math.max(1, ...[0, 1, 2].map((k) => (hi[k]! - lo[k]!) / 2)),
    // (a face's sheet is drawn with the curves it will have on the body; a whole body as it is, so an imported one loses nothing)
    buffers: () => { const b = buffers(mesh); return frame ? rounded(b.vertices, b.triangles) : b; },
    pick: (eye, dir) => pick(mesh, eye, dir),
    stroke: () => { end(); beginStroke(mesh); },
    dab(brush, p, radius, strength, detail, mirror) {
      dab(mesh, brush, p, radius, strength, detail);
      const off = across[0] * (p[0] - centre[0]) + across[1] * (p[1] - centre[1]) + across[2] * (p[2] - centre[2]);
      if (mirror && Math.abs(off) > radius * 0.3) dab(mesh, brush, [p[0] - 2 * off * across[0], p[1] - 2 * off * across[1], p[2] - 2 * off * across[2]], radius, strength, detail);
    },
    end: () => end(),
    abort() { if (end()) { undoStroke(mesh, strokes.pop()!); changed--; } },
    undo() {
      end();
      const j = strokes.pop();
      if (!j) return false;
      undoStroke(mesh, j);
      changed--;
      return true;
    },
    canUndo: () => strokes.length > 0,
    changed: () => changed > 0,
    count: () => ({ triangles: mesh.live, most: MAX_SCULPT_TRIANGLES, full: mesh.capped || mesh.live >= MAX_SCULPT_TRIANGLES }),
    command(now) {
      end();
      if (changed <= 0) return null;
      const b = buffers(mesh);
      let vertices = b.vertices;
      if (frame) {
        vertices = new Float32Array(b.vertices.length);
        for (let i = 0; i < b.vertices.length; i += 3) {
          const p = toFace(frame, [b.vertices[i]!, b.vertices[i + 1]!, b.vertices[i + 2]!]);
          vertices.set([p[0] - at.u0, p[1] - at.v0, p[2]], i);
        }
      }
      const data = packShells([{ vertices, triangles: b.triangles }]);
      // (a face sculpted again changes its own step; a body sculpted again right after does too)
      const last = now.steps[now.steps.length - 1];
      const same = target.step ?? (!frame && last?.type === "sculpt" && !last.params.face && last.params.body === target.body ? last.id : undefined);
      return same
        ? { type: "setStepParams", id: same, params: { data } }
        : { type: "addStep", step: { id: nextId(now, "s"), type: "sculpt", parts: [], params: { body: target.body, data, ...(target.face ? { face: faceText(target.face) } : {}) } } };
    },
  };
}

/**
 * Sculpting with nothing chosen first: the brush works on whatever flat face (or mesh body) is under it. Each face it is put to is opened then, as `sculpting` opens one, and Done keeps a step for each one brushed.
 */
export function sculptAnywhere(s: Scene, answer: Answer | null | undefined): Sculpting | null {
  const mesh = answer?.mesh, faces = answer?.faces;
  if (!mesh || !faces?.length || !answer.bodies?.length) return null;
  const bodies = Object.values(s.parts).flatMap((p) => (p.kind === "body" && p.id ? [{ ref: p.ref, id: p.id }] : []));
  if (!bodies.length) return null;

  // every triangle of the model with what it would open: a face of a body, a mesh body, or nothing (a curved face: it only hides what is behind it)
  interface Spot { key: string; target: Target & { ok: true } }
  const spots = new Map<string, Spot | null>();
  const soup: { a: number; b: number; c: number; key: string | null }[] = [];
  for (const f of faces) {
    const body = answer.bodies[(f.body as number | undefined) ?? 0]?.id;
    const ref = bodies.find((b) => b.id === body)?.ref;
    let key: string | null = null;
    if (body && ref) {
      const flat = f.n && f.d !== undefined ? { n: [f.n[0]!, f.n[1]!, f.n[2]!], d: f.d } : null;
      const part = flat && Object.entries(s.parts).find(([, p]) => p.kind === "plane" && p.origin === "body" && (bodies.length === 1 || p.of === ref) && !!p.kernelPlane && same({ n: [...p.kernelPlane.n], d: p.kernelPlane.d }, flat))?.[0] as Ref | undefined;
      const step = typeof f.op === "string" ? s.steps.find((t) => t.type === "sculpt" && opOf(t.id) === f.op) : undefined;
      let target: Target | null = null;
      if (step?.params.face) target = { ok: true, body, face: faceOf(step.params.face), step: step.id };
      else if (part) target = sculptTarget(s, [part], answer);
      else if (f.surface !== undefined) { const all = faces.filter((g) => ((g.body as number | undefined) ?? 0) === ((f.body as number | undefined) ?? 0)); if (all.every((g) => g.surface !== undefined)) target = { ok: true, body }; }
      if (target?.ok) {
        // (all of a body's faces on one plane are one sheet)
        key = !target.face ? `b:${body}` : target.step ? `s:${target.step}` : `f:${body}:${[...target.face.n, target.face.d].map((x) => x.toFixed(4)).join(",")}`;
        spots.set(key, { key, target });
      }
    }
    for (const g of (f.ranges as { start: number; count: number }[] | undefined) ?? [{ start: f.start, count: f.count }])
      for (let i = g.start; i + 2 < g.start + g.count; i += 3) soup.push({ a: mesh.triangles[i]!, b: mesh.triangles[i + 1]!, c: mesh.triangles[i + 2]!, key });
  }
  // (a sculpted face's flat remainder and its sculpted surface open the same step)
  const open = new Map<string, Sculpting>();
  let current: Sculpting | null = null;
  const strokes: Sculpting[][] = [];
  let stroke: Set<Sculpting> | null = null;
  let still: Shape | null = null;
  const vertices = Float32Array.from(mesh.vertices), normals = Float32Array.from(mesh.normals);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < vertices.length; i++) { const k = i % 3; lo[k] = Math.min(lo[k]!, vertices[i]!); hi[k] = Math.max(hi[k]!, vertices[i]!); }

  const nearest = (eye: Point, dir: Point): { at: Point; job: Sculpting | null; key: string | null } | null => {
    let best = Infinity, key: string | null = null, job: Sculpting | null = null;
    for (const t of soup) {
      if (t.key && open.has(t.key)) continue; // (drawn by its own mesh, below)
      const a = 3 * t.a, b = 3 * t.b, c = 3 * t.c, P = vertices;
      const e1 = [P[b]! - P[a]!, P[b + 1]! - P[a + 1]!, P[b + 2]! - P[a + 2]!], e2 = [P[c]! - P[a]!, P[c + 1]! - P[a + 1]!, P[c + 2]! - P[a + 2]!];
      const p = [dir[1] * e2[2]! - dir[2] * e2[1]!, dir[2] * e2[0]! - dir[0] * e2[2]!, dir[0] * e2[1]! - dir[1] * e2[0]!];
      const det = e1[0]! * p[0]! + e1[1]! * p[1]! + e1[2]! * p[2]!;
      if (det < 1e-12) continue;
      const to = [eye[0] - P[a]!, eye[1] - P[a + 1]!, eye[2] - P[a + 2]!];
      const u = (to[0]! * p[0]! + to[1]! * p[1]! + to[2]! * p[2]!) / det;
      if (u < 0 || u > 1) continue;
      const q = [to[1]! * e1[2]! - to[2]! * e1[1]!, to[2]! * e1[0]! - to[0]! * e1[2]!, to[0]! * e1[1]! - to[1]! * e1[0]!];
      const v = (dir[0] * q[0]! + dir[1] * q[1]! + dir[2] * q[2]!) / det;
      if (v < 0 || u + v > 1) continue;
      const d = (e2[0]! * q[0]! + e2[1]! * q[1]! + e2[2]! * q[2]!) / det;
      if (d > 0 && d < best) { best = d; key = t.key; }
    }
    for (const one of open.values()) {
      const at = one.pick(eye, dir);
      if (!at) continue;
      const d = (at[0] - eye[0]) * dir[0] + (at[1] - eye[1]) * dir[1] + (at[2] - eye[2]) * dir[2];
      if (d < best) { best = d; key = null; job = one; }
    }
    return best < Infinity ? { at: [eye[0] + dir[0] * best, eye[1] + dir[1] * best, eye[2] + dir[2] * best], job, key } : null;
  };
  const end = (): boolean => {
    const did = stroke ? [...stroke].filter((j) => j.end()) : [];
    if (did.length) strokes.push(did);
    stroke = null;
    return did.length > 0;
  };
  return {
    get still() {
      if (!still) {
        const keep: number[] = [];
        for (const t of soup) if (!t.key || !open.has(t.key)) keep.push(t.a, t.b, t.c);
        still = { vertices, normals, triangles: Uint32Array.from(keep) };
      }
      return still;
    },
    half: Math.max(1, ...[0, 1, 2].map((k) => (hi[k]! - lo[k]!) / 2)),
    buffers() {
      const all = [...open.values()].map((j) => j.buffers());
      const out: Shape = { vertices: new Float32Array(all.reduce((n, b) => n + b.vertices.length, 0)), normals: new Float32Array(all.reduce((n, b) => n + b.normals.length, 0)), triangles: new Uint32Array(all.reduce((n, b) => n + b.triangles.length, 0)) };
      let v = 0, t = 0;
      for (const b of all) {
        out.vertices.set(b.vertices, v); out.normals.set(b.normals, v);
        for (let i = 0; i < b.triangles.length; i++) out.triangles[t + i] = b.triangles[i]! + v / 3;
        v += b.vertices.length; t += b.triangles.length;
      }
      return out;
    },
    /** where the brush would touch: nothing on a face that cannot be sculpted. The face under it is the one the next touch is for */
    pick(eye, dir) {
      const hit = nearest(eye, dir);
      if (!hit) return null;
      if (hit.job) { current = hit.job; return hit.at; }
      const spot = hit.key ? spots.get(hit.key) : null;
      if (!spot) return null;
      const made = sculpting(s, answer, spot.target);
      if (!made) return null;
      open.set(spot.key, made);
      still = null;
      current = made;
      return hit.at;
    },
    stroke() { end(); stroke = new Set(); },
    dab(brush, at, radius, strength, detail, mirror) {
      if (!current) return;
      if (stroke && !stroke.has(current)) { current.stroke(); stroke.add(current); }
      current.dab(brush, at, radius, strength, detail, mirror);
    },
    end,
    abort() { if (stroke) for (const j of stroke) j.abort(); stroke = null; },
    undo() {
      end();
      const last = strokes.pop();
      if (!last) return false;
      for (const j of last) j.undo();
      return true;
    },
    canUndo: () => strokes.length > 0,
    changed: () => [...open.values()].some((j) => j.changed()),
    count: () => current?.count() ?? { triangles: 0, most: MAX_SCULPT_TRIANGLES, full: false },
    command(now) {
      end();
      const commands: Command[] = [];
      let scene = now;
      for (const j of open.values()) {
        const c = j.command(scene);
        if (!c) continue;
        commands.push(c);
        // (the next new step takes the next number)
        if (c.type === "addStep") scene = { ...bumpCounter(scene, c.step.id), steps: [...scene.steps, c.step] };
      }
      return commands.length > 1 ? { type: "batch", commands } : commands[0] ?? null;
    },
  };
}
