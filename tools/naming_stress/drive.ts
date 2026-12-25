// Runs one spec in a real session the way the app does (the same calls a pick and a number box end in), and asks the oracle (`model.ts`) after each edit where every reference should be.
import { kernel } from "../../app/src/compiler/kernel/index.ts";
import { worldRef } from "../../app/src/shared/ref.ts";
import type { Ref } from "../../app/src/shared/ref.ts";
import { createSession, run, scene, saveText, openSession, goToCursor, toggleInserting, undoUser } from "../../app/src/interaction/session.ts";
import type { Session } from "../../app/src/interaction/session.ts";
import { startOp } from "../../app/src/interaction/operations.ts";
import { runOp } from "../../app/src/interaction/runop.ts";
import { planeForDrawing } from "../../app/src/interaction/tools.ts";
import { projectCommand } from "../../app/src/interaction/project.ts";
import { actionsFor } from "../../app/src/interaction/actions.ts";
import { mateCommand } from "../../app/src/interaction/mate.ts";
import { mateStatus } from "../../app/src/operation/mates.ts";
import { projectionsOf } from "../../app/src/operation/projection.ts";
import { drawSquaredRectangle, drawRectangle, drawCircle } from "../../app/src/operation/build.ts";
import { nextId } from "../../app/src/operation/scene.ts";
import type { Command } from "../../app/src/operation/commands.ts";
import type { BoxF, HoleF, Model, V3, Side, Solid, Seg, Patch } from "./model.ts";
import { mergedFace, solidOf, piecesOf, edgeSegs, inside, volumeOf, pointIn, boundsOf, others, axisOf } from "./model.ts";
import type { Spec, RefSpec, Edit } from "./scenario.ts";
import { startModel, editModel } from "./scenario.ts";

await kernel.init();

export type Class = "right" | "told" | "false alarm" | "silent wrong" | "off face";
export interface Verdict { ref: string; kind: string; step: number; class: Class; why: string; /** the kind of the edit it was judged after */ edit?: string }
/** What was really exercised: each pick asked for and what became of it, each edit and whether the app took it. */
export interface Coverage { picks: { kind: string; fate: "judged" | "could not be made" | "not right when made" }[]; edits: { type: string; fate: "applied" | "changed nothing or refused" | "left out" | "broke a feature" }[] }
export interface Result { cover?: Coverage; seed: number; verdicts: Verdict[]; notes: string[]; reopen: string[]; undo: string[]; crashed?: string }

type Any = any; // eslint-disable-line
const XY = worldRef("XY");
const E = 1e-3;

interface Made { spec: RefSpec; /** the features and pushes there were when it was made */ known?: Set<string>; /** step, mate, relation or projection ids; sketch id */ steps: string[]; sketch?: string; mate?: string; relation?: string; projection?: string; parts?: Ref[]; peg?: string }
interface World { s: Session; model: Model; made: Made[]; /** drawn corners (rectangles) or centre and circle (holes) of each feature */ drawn: Map<string, { corners?: Ref[]; centre?: Ref; circle?: Ref }>; steps: Map<string, string>; block: string; baseCursor: number }

const parts = (s: Session): Any[] => Object.values(scene(s).parts);
const bodiesOf = (s: Session): Any[] => { const all = parts(s).filter((p) => p.kind === "body"); const named = all.filter((p) => p.ref !== "b/body/o"); return named.length ? named : all; };
const blockBody = (w: World): Any => { const all = bodiesOf(w.s); return all.find((b) => b.id === w.block) ?? all[0]; };
/** The faces or edges that belong to the block (not to a peg). */
const ofBlock = (w: World): Any[] => { const all = bodiesOf(w.s), b = blockBody(w); return parts(w.s).filter((p) => p.origin === "body" && p.kind !== "body" && (all.length < 2 || !p.of || p.of === b?.ref)); };
const tris = (p: Any): V3[][] => { const m: number[] = p.mesh ?? [], out: V3[][] = []; for (let i = 0; i + 8 < m.length; i += 9) out.push([[m[i]!, m[i + 1]!, m[i + 2]!], [m[i + 3]!, m[i + 4]!, m[i + 5]!], [m[i + 6]!, m[i + 7]!, m[i + 8]!]]); return out; };
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Whether the point is inside the block's surface (a ray, its crossings counted). */
function meshInside(faces: Any[], p: V3): boolean {
  const dir: V3 = norm([0.5773, 0.6131, 0.5393]);
  let n = 0;
  for (const f of faces) for (const [a, b, c] of tris(f)) {
    const e1 = sub(b!, a!), e2 = sub(c!, a!), h = cross(dir, e2), det = dot(e1, h);
    if (Math.abs(det) < 1e-12) continue;
    const s = sub(p, a!), u = dot(s, h) / det;
    if (u < 0 || u > 1) continue;
    const q = cross(s, e1), v = dot(dir, q) / det;
    if (v < 0 || u + v > 1) continue;
    if (dot(e2, q) / det > 1e-9) n++;
  }
  return n % 2 === 1;
}
const kernelInside = (w: World): ((p: V3) => boolean) => { const faces = ofBlock(w).filter((p) => p.kind === "plane"); return (p) => meshInside(faces, p); };

function flatFace(w: World, axis: 0 | 1 | 2, sign: number, c: number, point: V3): Any | null {
  const [u, v] = others(axis);
  for (const f of ofBlock(w)) {
    if (f.kind !== "plane" || f.curved || f.round || f.rounded || !f.mesh) continue;
    const n = norm(cross(f.u, f.v));
    if (Math.abs(n[axis] - sign) > E || Math.abs(f.at[axis] - c) > E) continue;
    for (const [a, b, d] of tris(f)) {
      const side = (p: V3, q: V3) => (q[u] - p[u]) * (point[v] - p[v]) - (q[v] - p[v]) * (point[u] - p[u]);
      const s1 = side(a!, b!), s2 = side(b!, d!), s3 = side(d!, a!);
      if ((s1 >= -1e-6 && s2 >= -1e-6 && s3 >= -1e-6) || (s1 <= 1e-6 && s2 <= 1e-6 && s3 <= 1e-6)) return f;
    }
  }
  return null;
}
/** The app's part for a face the model names: what a click on it would give. */
function faceRef(w: World, solid: Solid, face: string): Ref | null {
  if (face.endsWith(":wall")) {
    const h = solid.holes.find((x) => x.id === face.split(":")[0]);
    const f = h && ofBlock(w).find((p) => p.kind === "plane" && p.curved && Math.abs(p.curved.radius - h.r) < E && Math.hypot(p.curved.center[0] - h.cx, p.curved.center[1] - h.cy) < E);
    return f?.ref ?? null;
  }
  const piece = piecesOf(solid, face)[0];
  if (!piece) return null;
  for (const p of piece) { const q = pointIn(solid, p); if (q) { const f = flatFace(w, p.axis, p.sign, p.c, q); if (f) return f.ref; } }
  return null;
}
function edgeRef(w: World, seg: Seg): Ref | null {
  const get = (r: Ref): V3 => (scene(w.s).parts[r] as Any).at;
  const on = (q: V3) => [0, 1, 2].every((k) => (k === seg.axis ? q[k]! > seg.a[k]! - E && q[k]! < seg.b[k]! + E : Math.abs(q[k]! - seg.a[k]!) < E));
  const want = seg.b[seg.axis]! - seg.a[seg.axis]!;
  const e = ofBlock(w).find((p) => p.kind === "line" && !p.circle && !p.mid && on(get(p.a)) && on(get(p.b)) && Math.abs(Math.abs(get(p.b)[seg.axis]! - get(p.a)[seg.axis]!) - want) < E);
  return e?.ref ?? null;
}

// ---------- building ----------

function addBox(w: World, f: BoxF, mode?: "cut" | "add" | "new"): string {
  w.s = { ...w.s, sketchNow: null }; // (each figure begins a sketch of its own, as after Exit sketch: the controller ends the open one, and calls made past it do not; a cut put in early otherwise joined a later circle's sketch)
  const rect = drawSquaredRectangle(scene(w.s), XY, [f.x, f.y, 0], [f.x + f.w, f.y + f.d, 0], [1, 0, 0], [0, 1, 0]);
  w.s = run(w.s, rect.command);
  const id = nextId(scene(w.s), "s");
  w.s = run(w.s, { type: "addStep", step: { id, type: "extrude", parts: rect.lines, params: { depth: f.h, ...(mode ? { mode } : {}) } } });
  const corners = [...new Set(rect.lines.flatMap((l) => { const p = scene(w.s).parts[l] as Any; return [p.a, p.b]; }))] as Ref[];
  w.drawn.set(f.id, { corners });
  w.steps.set(f.id, id);
  return id;
}
function addHole(w: World, f: HoleF): string {
  w.s = { ...w.s, sketchNow: null };
  const c = drawCircle(scene(w.s), XY, [f.cx, f.cy, 0], f.r);
  w.s = run(w.s, c.command);
  const id = nextId(scene(w.s), "s");
  w.s = run(w.s, { type: "addStep", step: { id, type: "extrude", parts: [c.circle], params: { depth: 100, mode: "cut" } } });
  w.drawn.set(f.id, { centre: c.centre, circle: c.circle });
  w.steps.set(f.id, id);
  return id;
}
const addFeature = (w: World, f: BoxF | HoleF) => (f.kind === "hole" ? addHole(w, f) : addBox(w, f, f.kind === "cut" ? "cut" : "add"));
const stepParts = (s: Session) => scene(s).steps;
const broken = (w: World, id: string): string | null => w.s.outcome.errors[id] ?? w.s.outcome.skipped?.[id] ?? null;

/** Where the model and the kernel disagree about the block's shape (no picks involved), or null. `skip` are places a reference itself changes. */
function shapeDiffers(w: World, model: Model, rounds: boolean): string | null {
  const solid = solidOf(model), test = kernelInside(w);
  const [X, Y, Z] = solid.grid;
  let bad = 0, first = "";
  for (let i = 0; i < X.length - 1; i++) for (let j = 0; j < Y.length - 1; j++) for (let k = 0; k < Z.length - 1; k++) {
    // (off the middle, and more than a round's size away from the cell's sides where the cell is wide enough)
    const p: V3 = [X[i]! + (X[i + 1]! - X[i]!) * 0.47, Y[j]! + (Y[j + 1]! - Y[j]!) * 0.53, Z[k]! + (Z[k + 1]! - Z[k]!) * 0.49];
    if (Math.min(X[i + 1]! - X[i]!, Y[j + 1]! - Y[j]!, Z[k + 1]! - Z[k]!) < (rounds ? 1.9 : 0.1)) continue;
    if (solid.holes.some((h) => Math.abs(Math.hypot(p[0] - h.cx, p[1] - h.cy) - h.r) < 0.3)) continue;
    if (inside(solid, p) !== test(p)) { bad++; first ||= `at (${p.map((v) => v.toFixed(1))}) expected ${inside(solid, p) ? "solid" : "empty"}`; }
  }
  if (!rounds) {
    const v = blockBody(w)?.volume, want = volumeOf(solid);
    if (v !== undefined && Math.abs(v - want) > 0.05) return `volume ${v.toFixed(2)}, expected ${want.toFixed(2)}${first ? `; ${first}` : ""}`;
  }
  return bad ? `${bad} sample points differ, ${first}` : null;
}

export class Skip extends Error {}

/** Makes the part and the picks. A pick that cannot be made is left out, with a note. */
function build(spec: Spec, notes: string[]): World {
  const w: World = { s: createSession(kernel), model: [{ ...spec.base }], made: [], drawn: new Map(), steps: new Map(), block: "", baseCursor: 0 };
  addBox(w, spec.base);
  w.block = bodiesOf(w.s)[0]!.id;
  w.baseCursor = w.s.history.cursor;
  for (const f of spec.feats) {
    addFeature(w, f);
    w.model.push({ ...f });
    if (broken(w, w.steps.get(f.id)!)) throw new Skip(`feature ${f.id} could not be made: ${broken(w, w.steps.get(f.id)!)}`);
  }
  let pegs = 0;
  // (mates last: a peg is a body of its own, which later picks do not concern)
  const order = [...spec.refs].sort((a, b) => Number(a.kind.endsWith("mate")) - Number(b.kind.endsWith("mate")));
  for (const x of order) {
    const solid = solidOf(w.model);
    const skip = (why: string) => notes.push(`pick not made (${x.kind}): ${why}`);
    const before = w.s;
    const made: Made = { spec: x, steps: [], known: new Set(w.model.map((f) => f.id)) };
    const newSteps = () => stepParts(w.s).filter((st) => !stepParts(before).some((o) => o.id === st.id));
    const opStep = (sel: Ref[], kind: "pushpull" | "edge" | "hollow", value: number): boolean => {
      const r = startOp(scene(w.s), sel, kind);
      if (!r.ok) { skip(r.why); return false; }
      // (a push of a face a step's number made changes that number and keeps no face; `noEdit` makes the pull step of its own, the one the app writes when the steps after cannot take the new number, `runop.ts`)
      const done = runOp(w.s, kind === "pushpull" ? { ...r.op, value, typed: "", noEdit: true } : { ...r.op, value, typed: String(value) });
      if (!done) { skip("the tool made nothing"); return false; }
      w.s = done.session;
      const added = newSteps();
      if (added.length !== 1) { skip(`refused: ${w.s.message}`); w.s = before; return false; }
      made.steps = [added[0]!.id];
      if (broken(w, added[0]!.id)) { skip(`refused: ${broken(w, added[0]!.id)}`); w.s = before; return false; }
      return true;
    };
    if (x.kind === "push") {
      const ref = faceRef(w, solid, x.face);
      if (!ref) { skip("no such face on the body"); continue; }
      if (!opStep([ref], "pushpull", x.value)) continue;
      w.model.push({ kind: "push", id: x.id, face: x.face, dist: x.value });
    } else if (x.kind === "fillet" || x.kind === "chamfer") {
      const seg = edgeSegs(solid, x.face, x.face2!)[0];
      const ref = seg && edgeRef(w, seg);
      if (!ref) { skip("no such edge on the body"); continue; }
      if (!opStep([ref], "edge", x.kind === "fillet" ? x.value : -x.value)) continue;
    } else if (x.kind === "hollow") {
      const sel = [x.face, x.face2].filter((f): f is string => !!f).map((f) => faceRef(w, solid, f));
      if (sel.some((r) => !r)) { skip("no such face on the body"); continue; }
      if (!opStep(sel as Ref[], "hollow", x.value)) continue;
    } else if (x.kind === "sketch") {
      const ref = faceRef(w, solid, x.face);
      const piece = piecesOf(solid, x.face)[0];
      if (!ref || !piece) { skip("no such face on the body"); continue; }
      const patch = [...piece].sort((a, b) => (b.hi[0] - b.lo[0]) * (b.hi[1] - b.lo[1]) - (a.hi[0] - a.lo[0]) * (a.hi[1] - a.lo[1]))[0]!;
      const [u, v] = others(patch.axis);
      const corner = (s: number, t: number): V3 => { const q: V3 = [0, 0, 0]; q[patch.axis] = patch.c; q[u] = patch.lo[0] + (patch.hi[0] - patch.lo[0]) * s; q[v] = patch.lo[1] + (patch.hi[1] - patch.lo[1]) * t; return q; };
      w.s = { ...w.s, sketchNow: null };
      const pd = planeForDrawing(scene(w.s), ref);
      if (pd.command) w.s = run(w.s, pd.command);
      const eu: V3 = [0, 0, 0], ev: V3 = [0, 0, 0]; eu[u] = 1; ev[v] = 1;
      const rect = drawRectangle(scene(w.s), pd.plane as Ref, corner(0.3, 0.3), corner(0.7, 0.7), eu, ev);
      w.s = run(w.s, rect.command);
      const line = scene(w.s).parts[rect.lines[0]!] as Any;
      if (!line) { skip(`the rectangle was not drawn: ${w.s.message}`); w.s = before; continue; }
      made.sketch = line.sketch;
      made.parts = [...new Set(rect.lines.flatMap((l) => { const p = scene(w.s).parts[l] as Any; return [p.a, p.b]; }))] as Ref[];
      // (on every other seed a step is made from the sketch, as a body of its own: the kernel then finds the face itself, another way than for a sketch nothing is made from)
      if (spec.seed % 2) {
        const had = bodiesOf(w.s).map((b) => b.id), id = nextId(scene(w.s), "s");
        w.s = run(w.s, { type: "addStep", step: { id, type: "extrude", parts: rect.lines, params: { depth: 1, mode: "new" } } });
        const body = bodiesOf(w.s).find((b) => !had.includes(b.id));
        if (!body || broken(w, id)) { skip(`no step from the sketch: ${broken(w, id) ?? w.s.message}`); w.s = before; continue; }
        made.steps = [id];
        made.peg = body.id;
      }
    } else if (x.kind === "projection") {
      const ref = faceRef(w, solid, x.face);
      if (!ref) { skip("no such face on the body"); continue; }
      const plane = worldRef(x.face.includes(":z") ? "XY" : x.face.includes(":x") ? "YZ" : "XZ");
      const r = projectCommand(w.s, scene(w.s), plane, [ref], { what: "picked", kind: "reference" });
      if ("why" in r) { skip(r.why); continue; }
      w.s = run(w.s, r.command);
      const added = projectionsOf(scene(w.s)).filter((p) => !projectionsOf(scene(before)).some((o) => o.id === p.id));
      if (!added.length) { skip(`no projection: ${w.s.message}`); w.s = before; continue; }
      made.projection = added[0]!.id;
      made.sketch = added[0]!.sketch;
    } else if (x.kind === "constraint") {
      let target: Ref | null = null;
      if (x.face2) {
        const seg = edgeSegs(solid, x.face, x.face2)[0];
        const top = seg && seg.axis === 2 ? seg.b : null;
        target = top ? (ofBlock(w).find((p) => p.kind === "corner" && [0, 1, 2].every((k) => Math.abs(p.at[k] - top[k]!) < E))?.ref ?? null) : null;
      } else {
        const h = solid.holes.find((q) => q.id === x.face.split(":")[0]);
        const b = w.model[0] as BoxF;
        target = h ? (ofBlock(w).find((p) => p.kind === "line" && p.circle && Math.abs(p.circle.radius - h.r) < E && Math.hypot(p.circle.center[0] - h.cx, p.circle.center[1] - h.cy) < E && Math.abs(p.circle.center[2] - b.h) < E)?.ref ?? null) : null;
      }
      if (!target) { skip("no such corner or rim on the body"); continue; }
      w.s = { ...w.s, sketchNow: null };
      const c = drawCircle(scene(w.s), XY, [-20 - 7 * w.made.length, -15, 0], 1.25);
      w.s = run(w.s, c.command);
      const sel = [x.face2 ? c.centre : c.circle, target];
      const acts = actionsFor(scene(w.s), sel).filter((a) => a.group === "relation" && a.enabled);
      const act = acts.find((a) => a.id === (x.face2 ? "coincident" : "concentric")) ?? (x.face2 ? acts.find((a) => /coinc|onPoint|vertex/i.test(a.id)) : undefined);
      if (!act) { skip(`not offered (${acts.map((a) => a.id).join(",")})`); w.s = before; continue; }
      const n = scene(w.s).relations.length;
      w.s = run(w.s, act.run());
      if (scene(w.s).relations.length === n) { skip(`refused: ${w.s.message}`); w.s = before; continue; }
      made.relation = scene(w.s).relations.at(-1)!.id;
      made.parts = [c.centre];
    } else {
      const hole = x.kind === "holemate";
      const k = pegs++;
      const had = bodiesOf(w.s).map((b) => b.id);
      if (hole) addHole0(w, [-30 - 8 * k, 45, 0], 1);
      else addBox(w, { kind: "boss", id: `peg${k}`, x: -30 - 8 * k, y: 30, w: 2, d: 2, h: 2 }, "new");
      const peg = bodiesOf(w.s).find((b) => !had.includes(b.id));
      if (!peg) { skip("the peg was not made"); w.s = before; continue; }
      const s2 = solidOf(w.model);
      const target = faceRef(w, s2, x.face);
      const mine = parts(w.s).filter((p) => p.kind === "plane" && p.origin === "body" && p.of === peg.ref);
      const mover = hole ? mine.find((p) => p.curved)?.ref : mine.find((p) => !p.curved && norm(cross(p.u, p.v))[2] < -0.9)?.ref;
      if (!target || !mover) { skip("no face to mate"); w.s = before; continue; }
      const r = mateCommand(scene(w.s), hole ? "coaxial" : "flush", mover, target, 0, undefined, true, true);
      if (!("command" in r)) { skip(r.why); w.s = before; continue; }
      const n = scene(w.s).relations.length;
      w.s = run(w.s, r.command);
      if (scene(w.s).relations.length === n) { skip(`refused: ${w.s.message}`); w.s = before; continue; }
      made.mate = scene(w.s).relations.filter((q) => q.kind === "mate").at(-1)!.id;
      made.peg = peg.id;
    }
    w.made.push(made);
  }
  return w;
}
function addHole0(w: World, at: V3, r: number): void {
  w.s = { ...w.s, sketchNow: null };
  const c = drawCircle(scene(w.s), XY, at, r);
  w.s = run(w.s, c.command);
  w.s = run(w.s, { type: "addStep", step: { id: nextId(scene(w.s), "s"), type: "extrude", parts: [c.circle], params: { depth: 2, mode: "new" } } });
}

// ---------- editing ----------

/** The command (or commands) the app would make for an edit, applied to the session. False when the app did not take it. */
function applyEdit(w: World, e: Edit, before: Model, after: Model): boolean {
  const stamp = () => JSON.stringify([stepParts(w.s), parts(w.s).filter((p) => p.origin === "drawn").map((p) => p.at ?? p.radius ?? null)]);
  const was = stamp();
  const moveCorners = (id: string, from: BoxF, to: BoxF): Command => ({
    type: "batch",
    commands: w.drawn.get(id)!.corners!.map((ref) => {
      const at = (scene(w.s).parts[ref] as Any).at as V3;
      const x = Math.abs(at[0] - from.x) < 0.01 ? to.x : to.x + to.w, y = Math.abs(at[1] - from.y) < 0.01 ? to.y : to.y + to.d;
      return { type: "movePart", ref, to: [x, y, at[2]] };
    }),
  });
  const get = (m: Model, id: string) => m.find((f) => f.id === id)!;
  if (e.type === "height") w.s = run(w.s, { type: "setStepParams", id: w.steps.get("A")!, params: { depth: e.h } });
  else if (e.type === "depth") w.s = run(w.s, { type: "setStepParams", id: w.steps.get(e.f)!, params: { depth: e.h } });
  else if (e.type === "blocksize") w.s = run(w.s, moveCorners("A", get(before, "A") as BoxF, get(after, "A") as BoxF));
  else if (e.type === "move" || e.type === "size") w.s = run(w.s, moveCorners(e.f, get(before, e.f) as BoxF, get(after, e.f) as BoxF));
  else if (e.type === "hole") {
    const d = w.drawn.get(e.f)!, z = (scene(w.s).parts[d.centre!] as Any).at[2];
    w.s = run(w.s, { type: "batch", commands: [{ type: "movePart", ref: d.centre!, to: [e.cx, e.cy, z] }, { type: "setRadius", ref: d.circle!, radius: e.r }] });
  } else if (e.type === "remove") w.s = run(w.s, { type: "removeStep", id: w.steps.get(e.f)! });
  else if (e.type === "suppress") w.s = run(w.s, { type: "suppressStep", id: w.steps.get(e.f)!, on: true });
  else if (e.type === "value") {
    const m = w.made.find((q) => q.spec.id === e.ref), step = m && stepParts(w.s).find((st) => st.id === m.steps[0]);
    if (!step) return false;
    const params: Record<string, number> = m!.spec.kind === "push" ? { depth: e.value } : { value: (Math.sign(Number(step.params.value)) || 1) * e.value };
    w.s = run(w.s, { type: "setStepParams", id: step.id, params });
    if (stamp() === was) return false;
    w.made = w.made.map((q) => (q === m ? { ...q, spec: { ...q.spec, value: e.value } } : q)); // (a new list: the one before stands for the undo)
    return true;
  }
  else {
    w.s = toggleInserting(goToCursor(w.s, w.baseCursor));
    if (!w.s.history.inserting) w.s = toggleInserting(w.s);
    addFeature(w, e.feat);
    w.s = goToCursor(w.s, w.s.history.commands.length);
    if (w.s.history.inserting) w.s = toggleInserting(w.s); // (`doStepEnd`)
  }
  return stamp() !== was;
}

// ---------- judging ----------

interface Found { /** the reference is where the model says */ match: boolean; /** what the model says has happened to what was meant */ intent: "one" | "split" | "gone"; detail: string; offFace?: boolean }

/** Whether the app says anything about this reference, and what. */
function toldOf(w: World, m: Made): string | null {
  const o = w.s.outcome, out: string[] = [];
  for (const id of m.steps) {
    const why = o.errors[id] ?? o.skipped?.[id];
    if (why) out.push(`step broken: ${why}`);
    if (o.doubts?.[id]) out.push(`?: ${o.doubts[id]}`);
  }
  if (m.sketch) {
    if (o.doubts?.[`sk:${m.sketch}`]) out.push(`?: ${o.doubts[`sk:${m.sketch}`]}`);
    if (o.adrift?.[m.sketch]) out.push(`adrift: ${o.adrift[m.sketch]}`);
  }
  if (m.projection) {
    const r = projectionsOf(scene(w.s)).find((p) => p.id === m.projection) as Any;
    if (!r) out.push("the projection is gone");
    else if (r.lost) out.push(`lost: ${r.lost}`);
    else if (r.unsure?.length || (r.guess && r.guess !== r.agreed)) out.push("?");
    if (o.projections?.[m.projection]) out.push(o.projections[m.projection]!);
  }
  if (m.relation) {
    if (!scene(w.s).relations.some((r) => r.id === m.relation)) out.push("the constraint is gone");
    if (o.lost?.includes(m.relation)) out.push("lost");
    const rel = scene(w.s).relations.find((r) => r.id === m.relation) as Any;
    if (rel?.anchors && Object.values(rel.anchors).some((a: Any) => a?.guessed)) out.push("?");
    if (w.s.conflict?.culprits.includes(m.relation) || w.s.conflict?.victims.includes(m.relation)) out.push("flashes");
  }
  if (m.mate) {
    const st = mateStatus(scene(w.s)).find((x) => x.id === m.mate);
    if (!st) out.push("the mate is gone");
    else if (st.state !== "ok") out.push(`mate ${st.state}`);
    else if (st.unsure) out.push("?");
  }
  return out.length ? out.join("; ") : null;
}

function piecesNow(solid: Solid, face: string): Patch[][] { return piecesOf(solid, face); }
const intentOf = (n: number): "one" | "split" | "gone" => (n === 0 ? "gone" : n === 1 ? "one" : "split");

/** A face of the body that lies at a fillet's or chamfer's place: which of the expected stretches it covers. */
function roundFaces(w: World, x: RefSpec): Any[] {
  const flat = (p: Any) => !p.curved && !p.round && !p.rounded;
  if (x.kind === "fillet") return ofBlock(w).filter((p) => p.kind === "plane" && !flat(p) && Math.abs((p.curved?.radius ?? p.radius ?? -1) - x.value) < E);
  // a chamfer's face is flat and across two axes; it is this one's when it lies where this edge's chamfer would, and a face that lies at no chamfer's place is this one's when it is as wide
  const slant = ofBlock(w).filter((p) => {
    if (p.kind !== "plane" || !p.mesh) return false;
    const n = norm(cross(p.u, p.v));
    return n.filter((c) => Math.abs(c) < E).length === 1 && n.every((c) => Math.abs(c) < E || Math.abs(Math.abs(c) - Math.SQRT1_2) < E);
  });
  const solid = solidOf(madeModel(w));
  const chamfers = w.made.filter((m) => m.spec.kind === "chamfer").map((m) => m.spec);
  const at = (f: Any, c: RefSpec) => edgeSegs(solid, c.face, c.face2!).some((seg) => onSeg(f, seg, c));
  const width = (f: Any) => {
    const n = norm(cross(f.u, f.v)), run = n.findIndex((c) => Math.abs(c) < E);
    const [a, b] = others(run as 0 | 1 | 2), pts = tris(f).flat();
    return Math.hypot(Math.max(...pts.map((q) => q[a]!)) - Math.min(...pts.map((q) => q[a]!)), Math.max(...pts.map((q) => q[b]!)) - Math.min(...pts.map((q) => q[b]!)));
  };
  return slant.filter((f) => at(f, x) || (!chamfers.some((c) => at(f, c)) && (chamfers.length === 1 || Math.abs(width(f) - x.value * Math.SQRT2) < 0.02)));
}
function onSeg(f: Any, seg: Seg, x: RefSpec): boolean {
  const pts = tris(f).flat();
  const s = seg.convex ? -1 : 1;
  const axis: V3 = [0, 1, 2].map((k) => seg.a[k]! + s * x.value * (seg.na[k]! + seg.nb[k]!)) as V3;
  const n = norm([seg.na[0] + seg.nb[0], seg.na[1] + seg.nb[1], seg.na[2] + seg.nb[2]]);
  return pts.every((q) => {
    if (q[seg.axis]! < seg.a[seg.axis]! - x.value - 0.05 || q[seg.axis]! > seg.b[seg.axis]! + x.value + 0.05) return false;
    if (x.kind === "fillet") return Math.abs(Math.hypot(...([0, 1, 2].filter((k) => k !== seg.axis).map((k) => q[k]! - axis[k]!) as [number, number])) - x.value) < 0.03;
    return Math.abs(dot(n, sub(q, seg.a)) - s * x.value * Math.SQRT1_2) < 0.02;
  });
}

/** The model without the pushes that did not happen: those the app has said it could not make, and those that left the body exactly as it is without them. They are not in the shape everything else is judged on (a push that did nothing is judged itself, once; what stands on its face is not blamed for it too). */
const madeModel = (w: World, keep?: string): Model => w.model.filter((f) => !(f.kind === "push" && f.id !== keep && notMade(w).has(f.id)));
const notMadeOf = new WeakMap<Session, Set<string>>();
function notMade(w: World): Set<string> {
  let out = notMadeOf.get(w.s);
  if (out) return out;
  const rounds = stepParts(w.s).some((st) => st.type === "edgeMod");
  out = new Set(w.made.filter((q) => q.spec.kind === "push" && (q.steps.some((id) => broken(w, id)) ||
    (!shapeDiffers(w, w.model.filter((f) => f.id !== q.spec.id), rounds) && !!shapeDiffers(w, w.model, rounds)))).map((q) => q.spec.id));
  notMadeOf.set(w.s, out);
  return out;
}
function judge(w: World, m: Made): Found {
  const x = m.spec;
  // (the pick being judged stays in: a step of its own that broke is a thing that did not happen)
  // (a constraint to a corner and a sketch on a face stand at their place in History: what was pushed after them does not move them; a step put in earlier does)
  const made = madeModel(w, x.id).filter((f) => !(f.kind === "push" && (x.kind === "constraint" || x.kind === "sketch") && !m.known!.has(f.id)));
  const solid = solidOf(made);
  if (x.kind === "push") {
    const test = kernelInside(w);
    const rounds = stepParts(w.s).some((st) => st.type === "edgeMod");
    /** The places of a push's own face, and how many of them the body has moved. */
    const own = (p: RefSpec): { n: number; tried: number; ok: number } => {
      const then = solidOf(w.model, p.id);
      let tried = 0, ok = 0;
      for (const f of then.patches.filter((q) => q.owner === p.face)) {
        const q = pointIn(then, f);
        if (!q || Math.min(f.hi[0] - f.lo[0], f.hi[1] - f.lo[1]) < 0.3) continue;
        q[f.axis] += (f.sign * p.value) / 2;
        tried++;
        if (test(q) === inside(solid, q)) ok++;
      }
      return { n: piecesNow(then, p.face).length, tried, ok };
    };
    const { n, tried, ok } = own(x);
    const differs = shapeDiffers(w, made, rounds);
    // (the shape as a whole is judged too, but not held against this push when another push is the one whose own face did not move)
    const othersFail = !!differs && w.made.some((q) => q !== m && q.spec.kind === "push" && ((o) => o.ok < o.tried)(own(q.spec)));
    const match = n > 0 && ok === tried && (!differs || othersFail);
    return { match, intent: intentOf(n), detail: n === 0 ? `the face is gone${differs ? `; ${differs}` : ""}` : `${ok}/${tried} places of the face moved as asked (${n} piece(s))${differs ? `; ${differs}` : ""}` };
  }
  if (x.kind === "fillet" || x.kind === "chamfer") {
    const segs = edgeSegs(solid, x.face, x.face2!);
    const faces = roundFaces(w, x);
    const covered = segs.map((seg) => {
      const on = faces.filter((f) => onSeg(f, seg, x));
      const len = on.reduce((a, f) => { const t = tris(f).flat().map((q) => q[seg.axis]!); return a + Math.min(Math.max(...t), seg.b[seg.axis]!) - Math.max(Math.min(...t), seg.a[seg.axis]!); }, 0);
      return len > 0.6 * (seg.b[seg.axis]! - seg.a[seg.axis]!) - 1;
    });
    // (a small patch where two rounds meet is not a round of its own)
    const long = (f: Any) => { const pts = tris(f).flat(); return Math.max(...[0, 1, 2].map((k) => Math.max(...pts.map((q) => q[k]!)) - Math.min(...pts.map((q) => q[k]!)))) > 1.8; };
    const stray = faces.filter((f) => long(f) && !segs.some((seg) => onSeg(f, seg, x)));
    const match = segs.length > 0 && covered.every(Boolean) && !stray.length;
    const where = stray.length ? `; one is elsewhere, near (${tris(stray[0]).flat()[0]!.map((v) => v.toFixed(1))})` : "";
    return { match, intent: intentOf(segs.length), detail: `${covered.filter(Boolean).length}/${segs.length} stretches of the edge ${x.kind === "fillet" ? "rounded" : "chamfered"}, ${faces.length} face(s) of that size${where}` };
  }
  if (x.kind === "hollow") {
    const test = kernelInside(w);
    const wanted = [x.face, x.face2].filter((f): f is string => !!f);
    const open: string[] = [], shut: string[] = [];
    for (const face of [...new Set(solid.patches.map((p) => p.owner))].filter((o) => o !== "?" && o !== "-")) {
      let empty = 0, full = 0;
      for (const p of solid.patches.filter((q) => q.owner === face)) {
        const q = pointIn(solid, p);
        const [u, v] = others(p.axis);
        if (!q) continue;
        q[p.axis] -= p.sign * 0.5;
        // (away from the rim of the face, where a wall stands whether it is open or not)
        if ([[u, 1], [u, -1], [v, 1], [v, -1]].some(([k, s]) => { const t: V3 = [...q]; t[k as 0 | 1 | 2] += s! * 1.3; return !inside(solid, t); })) continue;
        test(q) ? full++ : empty++;
      }
      if (empty > full) open.push(face); else if (full) shut.push(face);
    }
    const there = wanted.filter((f) => piecesOf(solid, f).length);
    const missing = there.filter((f) => shut.includes(f)), extra = open.filter((f) => !wanted.includes(f));
    return { match: there.length === wanted.length && !missing.length && !extra.length, intent: there.length < wanted.length ? "gone" : wanted.some((f) => piecesOf(solid, f).length > 1) ? "split" : "one", detail: `open: ${open.join(", ") || "none"}; asked: ${wanted.join(", ")}` };
  }
  if (x.kind === "holemate") {
    const h = solid.holes.find((q) => q.id === x.face.split(":")[0]);
    const peg = bodiesOf(w.s).find((b) => b.id === m.peg);
    const c = peg?.bbox ? [(peg.bbox.min[0] + peg.bbox.max[0]) / 2, (peg.bbox.min[1] + peg.bbox.max[1]) / 2] : null;
    return { match: !!h && !!c && Math.hypot(c[0]! - h.cx, c[1]! - h.cy) < 0.01, intent: h ? "one" : "gone", detail: `pin at (${c?.map((v) => v!.toFixed(2))}), hole at ${h ? `(${h.cx}, ${h.cy})` : "none"}` };
  }
  if (x.kind === "constraint") {
    const at = (scene(w.s).parts[m.parts![0]!] as Any)?.at as V3 | undefined;
    let want: number[] | null = null, n = 0;
    if (x.face2) { const segs = edgeSegs(solid, x.face, x.face2).filter((s) => s.axis === 2); n = segs.length; want = segs.length ? [segs[0]!.a[0], segs[0]!.a[1]] : null; }
    else { const h = solid.holes.find((q) => q.id === x.face.split(":")[0]); n = h ? 1 : 0; want = h ? [h.cx, h.cy] : null; }
    const match = !!at && !!want && Math.hypot(at[0] - want[0]!, at[1] - want[1]!) < 0.01;
    return { match, intent: intentOf(n), detail: `the point is at (${at?.slice(0, 2).map((v) => v.toFixed(2))}), meant (${want ?? "nowhere"})` };
  }
  const pieces = piecesOf(solid, x.face);
  const axis = axisOf(x.face.split(":")[1] as Side);
  const c = pieces[0]?.[0]!.c;
  if (x.kind === "mate") {
    const sign = pieces[0]?.[0]!.sign;
    const peg = bodiesOf(w.s).find((b) => b.id === m.peg);
    const got = peg?.bbox ? (sign === 1 ? peg.bbox.min[axis] : peg.bbox.max[axis]) : undefined;
    return { match: got !== undefined && c !== undefined && Math.abs(got - c) < 0.01, intent: intentOf(pieces.length), detail: `the cube's face is at ${"xyz"[axis]}=${got?.toFixed(2)}, the meant face at ${c ?? "nowhere"}` };
  }
  if (x.kind === "projection") {
    const lines = parts(w.s).filter((p) => p.origin === "drawn" && p.kind === "line" && p.ref.startsWith(`d/${m.projection}.k`));
    const pts: V3[] = lines.flatMap((l) => [(scene(w.s).parts[l.a as Ref] as Any).at, (scene(w.s).parts[l.b as Ref] as Any).at]);
    const [u, v] = others(axis);
    if (!pieces.length) return { match: false, intent: "gone", detail: `the face is gone; ${lines.length} projected line(s)` };
    if (!pts.length) return { match: false, intent: intentOf(pieces.length), detail: "no projected lines" };
    const got = [Math.min(...pts.map((p) => p[u]!)), Math.min(...pts.map((p) => p[v]!)), Math.max(...pts.map((p) => p[u]!)), Math.max(...pts.map((p) => p[v]!))];
    const b = boundsOf(pieces.flat());
    const want = [b.lo[u]!, b.lo[v]!, b.hi[u]!, b.hi[v]!];
    // (a round or chamfer on an edge of the face takes that much off its outline, or adds it where the edge turns outward)
    const off = Math.max(0, ...w.made.filter((q) => q.spec.kind === "fillet" || q.spec.kind === "chamfer").map((q) => q.spec.value));
    return { match: got.every((g, i) => Math.abs(g - want[i]!) < off + 0.01), intent: intentOf(pieces.length), detail: `projected outline spans [${got.map((q) => q.toFixed(1))}], the face [${want.map((q) => q.toFixed(1))}]` };
  }
  // a sketch on a face: on the meant face's plane, and over the face
  const pts = m.parts!.map((r) => (scene(w.s).parts[r] as Any)?.at as V3);
  const on = c !== undefined && pts.every((p) => !!p && Math.abs(p[axis] - c) < 0.01);
  const mid = [0, 1, 2].map((k) => pts.reduce((a, p) => a + p[k]!, 0) / pts.length);
  const [u, v] = others(axis);
  const over = pieces.flat().some((p) => mid[u]! >= p.lo[0] - E && mid[u]! <= p.hi[0] + E && mid[v]! >= p.lo[1] - E && mid[v]! <= p.hi[1] + E);
  const body = m.peg ? bodiesOf(w.s).find((b) => b.id === m.peg) : undefined;
  const stands = !m.peg || (!!body?.bbox && c !== undefined && (Math.abs(body.bbox.min[axis] - c) < 0.01 || Math.abs(body.bbox.max[axis] - c) < 0.01));
  return { match: on && stands, offFace: on && stands && !over, intent: intentOf(pieces.length), detail: `the sketch is at ${"xyz"[axis]}=${pts[0]?.[axis]?.toFixed(2)}, the meant face at ${c ?? "nowhere"}${m.peg ? `, the body made from it spans ${body?.bbox ? `${body.bbox.min[axis].toFixed(2)}..${body.bbox.max[axis].toFixed(2)}` : "nothing (gone)"}` : ""}${on && !over ? "; it hangs off the face" : ""}` };
}

function classify(w: World, m: Made, step: number, said: string | null): Verdict {
  const f = judge(w, m);
  let told = toldOf(w, m);
  // (what was said only once, at the edit: counted as told, and named so)
  if (!told && !f.match && said) told = `said once: ${said}`;
  // (a face another has run into on the same plane is not one thing any more: a "?" on it is not held against the app)
  const solid = solidOf(madeModel(w));
  const merged = [m.spec.face, m.spec.face2].some((id) => !!id && !id.endsWith(":wall") && (mergedFace(solid, id) || solid.patches.some((p) => p.owner === "?" && piecesOf(solid, id).flat().some((q) => q.axis === p.axis && q.sign === p.sign && Math.abs(q.c - p.c) < E))));
  const cls: Class = told ? (f.match && f.intent === "one" && !merged ? "false alarm" : "told") : f.offFace ? "off face" : f.match ? "right" : "silent wrong";
  return { ref: m.spec.id, kind: m.spec.kind === "sketch" && m.peg ? "sketch+step" : m.spec.kind, step, class: cls, why: `${f.detail}${f.intent !== "one" ? ` [meant: ${f.intent}]` : ""}${merged ? " [another face now lies in the same plane]" : ""}${told ? ` | told: ${told}` : ""}` };
}

const NAMING_WORDS = /face|edge|mate|constraint|sketch|projection|corner|hole/i;

export function runSpec(spec: Spec, opts: { reopen?: boolean; undo?: boolean; /** to look at the session after each edit */ look?: (w: { s: Session; model: Model }, step: number) => void } = {}): Result {
  const out: Result = { seed: spec.seed, verdicts: [], notes: [], reopen: [], undo: [] };
  const cover: Coverage = { picks: [], edits: [] };
  out.cover = cover;
  try {
    // every pick must be right as made, or it says nothing about edits; a pick that is not is left out and the part made again without it (its step would change the others)
    let w: World;
    for (let without = spec.refs; ; ) {
      const notes: string[] = [];
      w = build({ ...spec, refs: without }, notes);
      opts.look?.(w, 0);
      const bad = w.made.map((m) => ({ m, v: classify(w, m, 0, null) })).filter((x) => x.v.class !== "right");
      if (!bad.length) {
        out.notes.push(...notes);
        for (const m of w.made) cover.picks.push({ kind: m.spec.kind === "sketch" && m.peg ? "sketch+step" : m.spec.kind, fate: "judged" });
        for (let i = 0; i < without.length - w.made.length; i++) { const x = without.filter((q) => !w.made.some((m) => m.spec.id === q.id))[i]!; cover.picks.push({ kind: x.kind, fate: "could not be made" }); }
        break;
      }
      const worst = bad.find((x) => x.m.spec.kind === "push") ?? bad[0]!; // (a push that did nothing also puts the others out)
      out.notes.push(`not right as made (${worst.m.spec.kind}, ${worst.v.class}): ${worst.v.why}`);
      cover.picks.push({ kind: worst.m.spec.kind, fate: "not right when made" });
      without = without.filter((x) => x.id !== worst.m.spec.id);
    }
    if (!w.made.length) return out;
    let prior: { s: Session; model: Model; verdicts: Verdict[]; made: Made[] } | null = null;
    let last: Verdict[] = [];
    let step = 0;
    let stopped = false;
    for (const e of spec.edits) {
      step++;
      const next = editModel(w.model, e);
      const type = e.type === "insert" ? `insert ${e.feat.kind}` : e.type;
      const took = (fate: Coverage["edits"][number]["fate"]) => cover.edits.push({ type, fate });
      if (!next) { took("left out"); out.notes.push(`edit left out (model): ${e.type}`); continue; }
      const kept = { s: w.s, model: w.model, verdicts: last, made: w.made };
      if (!applyEdit(w, e, w.model, next)) { took("changed nothing or refused"); out.notes.push(`edit not taken by the app (${e.type}): ${w.s.message}`); w.s = kept.s; continue; }
      w.model = next;
      const feature = stepParts(w.s).filter((st) => [...w.steps.values()].includes(st.id)).map((st) => broken(w, st.id)).find(Boolean);
      if (feature) { took("broke a feature"); out.notes.push(`stopped: a feature step broke after ${e.type}: ${feature}`); stopped = true; break; }
      if (e.type === "insert" && !bodiesOf(w.s).some((b) => b.id === w.block)) { took("broke a feature"); out.notes.push("stopped: the block's body changed its name"); stopped = true; break; }
      const said = w.s.message && NAMING_WORDS.test(w.s.message) ? w.s.message : null;
      prior = kept;
      took("applied");
      last = w.made.map((m) => ({ ...classify(w, m, step, said), edit: type }));
      out.verdicts.push(...last);
      opts.look?.(w, step);
    }
    if (!last.length || stopped) return out;
    if (opts.reopen !== false) {
      const r = openSession(kernel, saveText(w.s));
      if (!r.ok) out.reopen.push(`did not open: ${r.error}`);
      else {
        const again: World = { ...w, s: r.value };
        for (const [i, m] of w.made.entries()) {
          const v = classify(again, m, step, null);
          const was = last[i]!;
          if (v.class !== was.class) out.reopen.push(`${v.ref} ${v.kind}: ${was.class} before saving, ${v.class} after reopening (${v.why})`);
        }
      }
    }
    if (opts.undo !== false && prior?.verdicts.length && spec.edits.at(-1)?.type !== "insert") {
      const back: World = { ...w, s: undoUser(w.s), model: prior.model, made: prior.made };
      for (const [i, m] of back.made.entries()) {
        const v = classify(back, m, step - 1, null);
        const was = prior.verdicts[i]!;
        if (v.class !== was.class) out.undo.push(`${v.ref} ${v.kind}: ${was.class} before the edit, ${v.class} after undo (${v.why})`);
      }
    }
  } catch (e) {
    if (e instanceof Skip) out.notes.push(e.message);
    else out.crashed = e instanceof Error ? `${e.message}\n${(e.stack ?? "").split("\n").slice(1, 5).join("\n")}` : String(e);
  }
  return out;
}
export { startModel };
