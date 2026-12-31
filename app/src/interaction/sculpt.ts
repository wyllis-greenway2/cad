// Sculpting (`dec_sculpt`): the brushes work a body like clay. Its triangles are taken into a mesh, worked stroke by stroke, and Done keeps a History step `sculpt`: for an exact body its surface as it was and as it was
// left, so that material is added to and scraped from the exact body; for a mesh body the new mesh.
import { images, moved, type MirrorAxes } from "../math/mirror.ts";
import type { Command } from "../operation/commands.ts";
import type { Scene } from "../operation/scene.ts";
import { bumpCounter, nextId } from "../operation/scene.ts";
import type { Ref } from "../shared/ref.ts";
import { DAB_SPACING, beginStroke, buffers, endStroke, evenOut, grabStart, grabTo, pick, polish, sculptMesh, polishWhole, smoothWhole, undoStroke, MAX_SCULPT_TRIANGLES, PROTECT, SOFT, keeping, type Brush, type Detail, type FitChoice, type Point, type SculptMesh, type Stroke } from "../math/sculptmesh.ts";
import { ROUGH_SHARP, sharpEdged } from "../math/rounded.ts";
import { packShells, unpackShells } from "./enginefiles.ts";
import { meshData, openSculptThread, touch, THREADED, type FromThread, type Picture, type Thread, type Touch } from "./sculptwork.ts";

export const SCULPT_ID = "tool:sculpt";
export type { Brush, Detail, FitChoice, Point };
export { DAB_SPACING };

export { PROTECT, SOFT }; // (the sculpting bar's: the ui layer asks them of this one)
/**
 * The newest step, when it is a push, a pull or a resize made on a body sculpted whole: what it does to the sculpting can be chosen (`dec_sculpt`). `cut` is what it does now.
 */
export function clayChoice(s: Scene): { step: string; cut: boolean } | null {
  const last = s.steps[s.steps.length - 1];
  if (last?.type !== "pushPull" || Number(last.params.cmove) === 1 || !s.steps.some((x) => x.type === "sculpt" && !x.params.face)) return null;
  const said = last.params.clay;
  return { step: last.id, cut: said === "cut" || (said !== "stretch" && last.params.cax === undefined) };
}

/** What of a kernel's answer is read here. */
interface Answer {
  mesh?: { vertices: ArrayLike<number>; normals: ArrayLike<number>; triangles: ArrayLike<number> } | null;
  faces?: readonly { start: number; count: number; body?: unknown; ranges?: unknown; surface?: unknown }[] | null;
  bodies?: readonly { id: string }[] | null;
}
type Face = NonNullable<Answer["faces"]>[number];

export type Target =
  | { ok: true; body: string }
  | { ok: false; why: string };

/** The body that is sculpted: the one the selection is on, else the only one. With several and none chosen, the brush takes the one it is put to. */
export function sculptTarget(s: Scene, selection: readonly Ref[]): Target {
  const bodies = Object.values(s.parts).flatMap((p) => (p.kind === "body" && p.id ? [{ ref: p.ref, id: p.id }] : []));
  if (!bodies.length) return { ok: false, why: "make or import a body first" };
  for (const r of selection) {
    const p = s.parts[r];
    if (!p) continue;
    const b = p.kind === "body" ? bodies.find((x) => x.ref === p.ref) : p.origin === "body" ? bodies.find((x) => x.ref === p.of) : undefined;
    if (b) return { ok: true, body: b.id };
  }
  return bodies.length === 1 ? { ok: true, body: bodies[0]!.id } : { ok: false, why: "select a body" };
}

export interface Shape { vertices: Float32Array; normals: Float32Array; triangles: Uint32Array }

const trianglesOf = (all: NonNullable<Answer["mesh"]>, faces: readonly Face[]): number[] => {
  const out: number[] = [];
  for (const f of faces) for (const g of (f.ranges as { start: number; count: number }[] | undefined) ?? [{ start: f.start, count: f.count }]) for (let i = g.start; i < g.start + g.count; i++) out.push(all.triangles[i]!);
  return out;
};
const facesOf = (answer: Answer, index: number): Face[] => (answer.faces ?? []).filter((f) => answer.bodies!.length === 1 || (f.body ?? 0) === index);

export interface Sculpting {
  /** a smooth cage in hand, not a mesh (`interaction/cage.ts`) */
  readonly cage?: true;
  /** a cage that takes no added lines (one over several faces) */
  readonly noLines?: true;
  /** the lines of its net, as pairs of ends, when they are shown */
  net?(): Float32Array | null;
  /** what is not brushed (the body's other faces): drawn beside the mesh */
  readonly still: Shape | null;
  /** half the largest length of what is brushed: the brush's sizes follow it */
  readonly half: number;
  buffers(): Shape;
  pick(eye: Point, dir: Point): Point | null;
  stroke(): void;
  dab(brush: Brush, at: Point, radius: number, strength: number, detail: Detail, mirror: MirrorAxes, fit?: FitChoice): void;
  /** takes hold of the surface at `at`, to be drawn by `drag` */
  grab(at: Point, radius: number, detail: Detail, mirror: MirrorAxes): void;
  /** draws what is held this far from where it was taken */
  drag(by: Point): void;
  /** one pass of Smooth form, or of Polish, over the whole body, as a stroke of its own; false when there is no body to do it to or nothing moved */
  wholeBody?(brush: "form" | "polish", strength: number, choice: FitChoice): boolean;
  /** why the stroke just over did nothing, when it can be said */
  why?(): "short" | "nosides" | "wide" | undefined;
  /** the stroke is over; whether it changed anything */
  end(): boolean;
  /** the stroke being made is given up */
  abort(): void;
  undo(): boolean;
  canUndo(): boolean;
  redo(): boolean;
  canRedo(): boolean;
  /** where the mirrored touches of one at `p` go (none on a mirror plane) */
  mirrored(p: Point, radius: number, mirror: MirrorAxes): Point[];
  /** the axes it cannot mirror across */
  readonly noMirror?: MirrorAxes;
  changed(): boolean;
  /** a stroke is still being worked off the page's thread; `watch` is told as its pictures and its end come */
  pending?(): boolean;
  watch?(told: () => void): void;
  /** the job is over: its thread is let go */
  close?(): void;
  count(): { triangles: number; most: number; full: boolean };
  /** the step to make or change, or null when nothing was sculpted */
  command(s: Scene): Command | null;
}

export function sculpting(s: Scene, answer: Answer | null | undefined, target: Target & { ok: true }): Sculpting | null {
  const index = answer?.bodies?.findIndex((b) => b.id === target.body) ?? -1;
  if (!answer?.mesh || index < 0) return null;
  const all = answer.mesh, mine = facesOf(answer, index);
  // (a mesh body keeps its new mesh; an exact one keeps what it was and what it became)
  const isMesh = mine.length > 0 && mine.every((f) => f.surface === "mesh" || f.surface === "cut"); // (a round exact face has a `surface` too: the kind of it)
  const list = trianglesOf(all, mine);
  const mesh: SculptMesh = sculptMesh(all.vertices, list);
  if (!mesh.live) return null;
  const box = [0, 1, 2].map((k) => { let lo = Infinity, hi = -Infinity; for (let i = k; i < mesh.P.length; i += 3) { lo = Math.min(lo, mesh.P[i]!); hi = Math.max(hi, mesh.P[i]!); } return hi - lo; });
  // (the exact surface's own normals, so that a round wall stays round as it is cut finer; not where a triangle was dropped as it was read, which puts them out of step)
  const normals = mesh.live * 3 === list.length ? list.flatMap((i) => [all.normals[3 * i]!, all.normals[3 * i + 1]!, all.normals[3 * i + 2]!]) : undefined;
  evenOut(mesh, Math.max(0.5, Math.max(...box) / 24), undefined, normals);
  const start = buffers(mesh);

  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < start.vertices.length; i++) { const k = i % 3; lo[k] = Math.min(lo[k]!, start.vertices[i]!); hi[k] = Math.max(hi[k]!, start.vertices[i]!); }
  const centre = [0, 1, 2].map((k) => (lo[k]! + hi[k]!) / 2) as Point;
  const strokes: Stroke[] = [], undone: Stroke[] = [];
  let changed = 0;
  /** what the grab being made does with a drag: one move, or two when mirrored */
  let held: (by: Point) => Point[] = (by) => [by];
  // The heavy brushes are worked off the page's thread (`sculptwork.ts`). Until a stroke's answer is in, the page's mesh is as it was and the stroke's touches are kept here, so that whatever needs the result at
  // once (Undo, Done, another brush) works them on the page instead.
  let thread: Thread | null = null, synced = false, ids = 0, told: () => void = () => {};
  let waiting: { id: number; touches: Touch[]; ended: boolean }[] = [];
  let seen: { picture: Picture; live: number; capped: boolean } | null = null;
  const keep = (j: Stroke): void => { strokes.push(j); if (strokes.length > 50) strokes.shift(); changed++; };
  const onPage = (): boolean => { polish(mesh); const j = endStroke(mesh); if (!j || !j.P.size) return false; keep(j); undone.length = 0; return true; };
  const letGo = (): void => { thread?.close(); thread = null; synced = false; seen = null; };
  /** works on the page whatever the thread has not answered for, and lets the thread go (it is behind) */
  const settle = (): void => {
    if (!waiting.length) return;
    const left = waiting;
    waiting = [];
    letGo();
    for (const w of left) { beginStroke(mesh); for (const t of w.touches) touch(mesh, t); onPage(); }
  };
  const hear = (a: FromThread): void => {
    const first = waiting[0];
    if (!first || a.id < first.id) return;
    seen = { picture: a.picture, live: a.live, capped: a.capped };
    if (a.done && a.id === first.id) {
      waiting.shift();
      if (a.done.stroke) keep(undoStroke(mesh, a.done.stroke));
      mesh.capped = a.capped;
      if (!waiting.length) seen = null;
    }
    told();
  };
  /** sends a touch to the thread; false when there is none to be had */
  const send = (t: Touch): boolean => {
    thread ??= openSculptThread(hear, () => { thread = null; settle(); told(); });
    if (!thread) return false;
    let w = waiting[waiting.length - 1];
    if (!w || w.ended) {
      // (the thread has its own copy of the mesh, taken again after anything was done on the page)
      if (!synced && !waiting.length) { thread.send({ mesh: meshData(mesh), rough: isMesh }); synced = true; }
      waiting.push((w = { id: ++ids, touches: [], ended: false }));
      undone.length = 0;
    }
    w.touches.push(t);
    thread.send({ id: w.id, touch: t });
    return true;
  };
  const end = (): boolean => {
    const w = waiting[waiting.length - 1];
    if (w && !w.ended) { w.ended = true; thread?.send({ id: w.id, end: true }); endStroke(mesh); return true; }
    return onPage();
  };
  /** before the page changes its own mesh */
  const own = (): void => { settle(); synced = false; if (!mesh.journal) beginStroke(mesh); };
  const mirrored = (p: Point, radius: number, mirror: MirrorAxes): Point[] => images(p, centre, radius, mirror).map((i) => i.at);
  const others = isMesh && answer.bodies!.length === 1 ? null : trianglesOf(all, (answer.faces ?? []).filter((f) => !mine.includes(f)));
  return {
    still: others ? { vertices: Float32Array.from(all.vertices), normals: Float32Array.from(all.normals), triangles: Uint32Array.from(others) } : null,
    half: Math.max(1, ...[0, 1, 2].map((k) => (hi[k]! - lo[k]!) / 2)),
    // (drawn as it is, which is what goes on the body: cutting only the bent triangles finer bunched small ones among large ones)
    buffers: () => { if (waiting.length && seen) return seen.picture; const b = buffers(mesh); return sharpEdged(b.vertices, b.triangles, isMesh ? ROUGH_SHARP : undefined); },
    pick: (eye, dir) => pick(mesh, eye, dir),
    stroke: () => { end(); beginStroke(mesh); },
    dab(brush, p, radius, strength, detail, mirror, fit) {
      for (const at of [p, ...mirrored(p, radius, mirror)]) {
        const t: Touch = { brush, at, radius, strength, detail, choice: fit ? { ...fit } : undefined };
        if (THREADED.has(brush) && send(t)) continue;
        own();
        touch(mesh, t);
      }
    },
    mirrored,
    grab(p, radius, detail, mirror) {
      own();
      const to = images(p, centre, radius, mirror);
      held = (by) => moved(by, p, centre, radius, mirror, to);
      grabStart(mesh, [p, ...to.map((i) => i.at)], radius, detail);
    },
    drag(by) { grabTo(mesh, held(by)); },
    why: () => mesh.unridged,
    wholeBody(brush, strength, choice) {
      end(); settle(); synced = false; beginStroke(mesh);
      if (brush === "polish") polishWhole(mesh, choice.wave, keeping(mesh, choice.protect ?? PROTECT)); else smoothWhole(mesh, choice.broad, strength, keeping(mesh, choice.protect ?? PROTECT));
      return end();
    },
    end: () => end(),
    abort() {
      // (a stroke on the thread is dropped where it is; the thread's copy has its touches, so it is let go)
      if (waiting.length && !waiting[waiting.length - 1]!.ended) { waiting.pop(); settle(); letGo(); endStroke(mesh); return; }
      settle();
      const again = undone.slice(); if (end()) { undoStroke(mesh, strokes.pop()!); changed--; } undone.splice(0, undone.length, ...again);
    }, // (a touch given up, as for a zoom with two fingers, leaves Redo as it was)
    undo() {
      end(); settle(); synced = false;
      const j = strokes.pop();
      if (!j) return false;
      undone.push(undoStroke(mesh, j));
      changed--;
      return true;
    },
    canUndo: () => strokes.length > 0 || waiting.length > 0,
    redo() {
      const j = undone.pop();
      if (!j) return false;
      settle(); synced = false;
      strokes.push(undoStroke(mesh, j));
      changed++;
      return true;
    },
    canRedo: () => undone.length > 0,
    changed: () => changed > 0 || waiting.length > 0,
    pending: () => waiting.length > 0,
    watch(f) { told = f; },
    close() { settle(); letGo(); },
    count: () => { const at = waiting.length && seen ? seen : mesh; return { triangles: at.live, most: MAX_SCULPT_TRIANGLES, full: at.capped || at.live >= MAX_SCULPT_TRIANGLES }; },
    command(now) {
      end(); settle();
      if (changed <= 0) return null;
      const after = buffers(mesh);
      // (the same body sculpted again right after is the same step: an exact body keeps what it was before the first of them)
      const last = now.steps[now.steps.length - 1];
      const again = last?.type === "sculpt" && !last.params.face && last.params.body === target.body ? last : undefined;
      const kept = again ? unpackShells(String(again.params.data)) : null;
      const data = packShells(isMesh && !(kept && kept.length === 2) ? [after] : [kept?.length === 2 ? kept[0]! : start, after]);
      return again
        ? { type: "setStepParams", id: again.id, params: { data } }
        : { type: "addStep", step: { id: nextId(now, "s"), type: "sculpt", parts: [], params: { body: target.body, data } } };
    },
  };
}

/**
 * Sculpting with several bodies and none chosen: the brush takes the body it is put to. Each is opened then, as `sculpting` opens one, and Done keeps a step for each one brushed.
 */
export function sculptAnywhere(s: Scene, answer: Answer | null | undefined, openBody: (id: string) => Sculpting | null = (id) => sculpting(s, answer, { ok: true, body: id })): Sculpting | null {
  const mesh = answer?.mesh;
  if (!mesh || !answer.faces?.length || !answer.bodies?.length) return null;
  const vertices = Float32Array.from(mesh.vertices), normals = Float32Array.from(mesh.normals);
  const whole = answer.bodies.map((b, i) => ({ id: b.id, triangles: trianglesOf(mesh, facesOf(answer, i)) }));
  const open = new Map<string, Sculpting>();
  let current: Sculpting | null = null;
  // (the first body a brush touches is the only one until Done: a stray stroke does not reach one behind)
  let locked: Sculpting | null = null;
  const strokes: Sculpting[][] = [], undone: Sculpting[][] = [];
  let stroke: Set<Sculpting> | null = null;
  let still: Shape | null = null;
  let told: () => void = () => {};
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < vertices.length; i++) { const k = i % 3; lo[k] = Math.min(lo[k]!, vertices[i]!); hi[k] = Math.max(hi[k]!, vertices[i]!); }

  /** How far along the line of sight a body not yet opened is met. */
  const met = (tris: readonly number[], eye: Point, dir: Point): number => {
    let best = Infinity;
    for (let t = 0; t + 2 < tris.length; t += 3) {
      const a = 3 * tris[t]!, b = 3 * tris[t + 1]!, c = 3 * tris[t + 2]!, P = vertices;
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
      if (d > 0 && d < best) best = d;
    }
    return best;
  };
  const end = (): boolean => {
    const did = stroke ? [...stroke].filter((j) => j.end()) : [];
    if (did.length) { strokes.push(did); undone.length = 0; }
    stroke = null;
    return did.length > 0;
  };
  return {
    get still() {
      // (a cage takes only some of a body's faces: the rest of that body is drawn with the bodies not opened)
      still ??= { vertices, normals, triangles: Uint32Array.from([...whole.filter((b) => !open.has(b.id)).flatMap((b) => b.triangles), ...[...open.values()].flatMap((j) => (j.cage && j.still ? [...j.still.triangles] : []))]) };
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
    /** where the brush would touch; the body under it is the one the next touch is for */
    pick(eye, dir) {
      if (locked) return locked.pick(eye, dir);
      let best = Infinity, job: Sculpting | null = null, id: string | null = null;
      for (const one of open.values()) {
        const at = one.pick(eye, dir);
        if (!at) continue;
        const d = (at[0] - eye[0]) * dir[0] + (at[1] - eye[1]) * dir[1] + (at[2] - eye[2]) * dir[2];
        if (d < best) { best = d; job = one; }
      }
      for (const b of whole) {
        if (open.has(b.id)) continue;
        const d = met(b.triangles, eye, dir);
        if (d < best) { best = d; job = null; id = b.id; }
      }
      if (best === Infinity) return null;
      if (!job) {
        job = openBody(id!);
        if (!job) return null;
        open.set(id!, job);
        job.watch?.(told);
        still = null;
      }
      current = job;
      return [eye[0] + dir[0] * best, eye[1] + dir[1] * best, eye[2] + dir[2] * best];
    },
    stroke() { end(); stroke = new Set(); },
    dab(brush, at, radius, strength, detail, mirror, fit) {
      if (!current) return;
      locked = current;
      if (stroke && !stroke.has(current)) { current.stroke(); stroke.add(current); }
      current.dab(brush, at, radius, strength, detail, mirror, fit);
    },
    grab(at, radius, detail, mirror) {
      if (!current) return;
      locked = current;
      if (stroke && !stroke.has(current)) { current.stroke(); stroke.add(current); }
      current.grab(at, radius, detail, mirror);
    },
    drag(by) { current?.drag(by); },
    why: () => current?.why?.(),
    wholeBody(brush, strength, choice) {
      end();
      // (the body the brush was last on, or the only one there is)
      let job = current;
      if (!job && answer.bodies!.length === 1) { job = openBody(answer.bodies![0]!.id); if (job) { job.watch?.(told); open.set(answer.bodies![0]!.id, job); current = job; still = null; } }
      if (!job?.wholeBody?.(brush, strength, choice)) return false;
      locked = job;
      strokes.push([job]); undone.length = 0;
      return true;
    },
    end,
    net: () => current?.net?.() ?? null,
    abort() { if (stroke) for (const j of stroke) j.abort(); stroke = null; if (!strokes.length && !undone.length) locked = null; }, // (a touch given up before anything was done holds no body)
    undo() {
      end();
      const last = strokes.pop();
      if (!last) return false;
      for (const j of last) j.undo();
      undone.push(last);
      return true;
    },
    canUndo: () => strokes.length > 0,
    redo() {
      const next = undone.pop();
      if (!next) return false;
      for (const j of next) j.redo();
      strokes.push(next);
      return true;
    },
    canRedo: () => undone.length > 0,
    mirrored: (p, radius, mirror) => current?.mirrored(p, radius, mirror) ?? [],
    changed: () => [...open.values()].some((j) => j.changed()),
    pending: () => [...open.values()].some((j) => j.pending?.()),
    watch(f) { told = f; for (const j of open.values()) j.watch?.(f); },
    close() { for (const j of open.values()) j.close?.(); },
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
