// Further families of the stress test, each with a seed space of its own (`--family` in `tools/naming_stress.ts`): the random parts of `scenario.ts` and their numbers are not touched by anything here.
//   alike       look-alike pieces (equal slots; a ring cut by equal holes): push/pull, hollow, sketch + boss, fillet on one piece, through moves, resizes, more slots, turns and a mirror on itself
//   partial     figures that come to miss the body: a repeat or mirror of a feature, a loft cut, a sweep cut, a cut flush with a side, a figure on a fixed plane over a lower or higher body
//   size        fillet and chamfer sizes on a cut body, changed by the step's number or by a pull on the round face of one piece
//   looks       body names, colours and Moves through History edits (remove, suppress, suppress and back, reorder, a cut put in early, a slot moved)
//   holepocket  a pocket that comes to take part of a hole, and a chamfer on that hole's rim
// Judged: right / told / false alarm / silent wrong / silently lost, from the parameters alone (no name the app made is read).
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { kernel } from "../../app/src/compiler/kernel/index.ts";
import { worldRef, drawnRef } from "../../app/src/shared/ref.ts";
import { createSession, run, scene, goToCursor, toggleInserting } from "../../app/src/interaction/session.ts";
import { startOp } from "../../app/src/interaction/operations.ts";
import { runOp } from "../../app/src/interaction/runop.ts";
import { planeForDrawing } from "../../app/src/interaction/tools.ts";
import { moveCommand } from "../../app/src/interaction/reorder.ts";
import { drawRectangle, drawCircle, drawChain } from "../../app/src/operation/build.ts";
import { nextId, figureParams } from "../../app/src/operation/scene.ts";
import { rng } from "./scenario.ts";

export type Class = "right" | "told" | "false alarm" | "silent wrong" | "silently lost";
export interface Verdict { kind: string; edit: string; step: number; class: Class; why: string }
export interface FamilyResult { family: string; seed: number; sub: string; words: string[]; verdicts: Verdict[]; notes: string[]; crashed?: string }
export const FAMILIES = ["alike", "partial", "size", "looks", "holepocket"] as const;
type Family = (typeof FAMILIES)[number];

type Any = any; // eslint-disable-line
type S = Any;
type V3 = [number, number, number];
type R = ReturnType<typeof rng>;
const XY = worldRef("XY");
class Skip extends Error {}

// ---------- the app, driven ----------

const parts = (s: S): Any[] => Object.values(scene(s).parts);
const bodies = (s: S): Any[] => { const all = parts(s).filter((p) => p.kind === "body" && p.bbox); const named = all.filter((p) => p.ref !== "b/body/o"); return named.length ? named : all; };
const faces = (s: S): Any[] => parts(s).filter((p) => p.kind === "plane" && p.origin === "body" && p.mesh);
const points = (p: Any): V3[] => { const out: V3[] = []; for (let i = 0; i + 2 < p.mesh.length; i += 3) out.push([p.mesh[i], p.mesh[i + 1], p.mesh[i + 2]]); return out; };
const span = (p: Any, k: number): [number, number] => { const v = points(p).map((q) => q[k]!); return [Math.min(...v), Math.max(...v)]; };
const flatAt = (s: S, k: number, c: number): Any[] => faces(s).filter((p) => !p.curved && !p.rounded && !p.round && points(p).every((q) => Math.abs(q[k]! - c) < 1e-3));
const volume = (s: S): number => bodies(s).reduce((a, b) => a + (b.volume ?? 0), 0);

/** Whether the point is in some body: a ray's crossings of the faces. */
function inside(s: S, p: V3): boolean {
  const d: V3 = [0.5773, 0.6131, 0.5393], sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  let n = 0;
  for (const f of faces(s)) {
    const q = points(f);
    for (let i = 0; i + 2 < q.length; i += 3) {
      const e1 = sub(q[i + 1]!, q[i]!), e2 = sub(q[i + 2]!, q[i]!), h = cross(d, e2), det = dot(e1, h);
      if (Math.abs(det) < 1e-12) continue;
      const v0 = sub(p, q[i]!), u = dot(v0, h) / det;
      if (u < 0 || u > 1) continue;
      const g = cross(v0, e1), v = dot(d, g) / det;
      if (v < 0 || u + v > 1) continue;
      if (dot(e2, g) / det > 1e-9) n++;
    }
  }
  return n % 2 === 1;
}

const fresh = (): S => createSession(kernel);
const broke = (s: S, id: string): string | null => s.outcome.errors[id] ?? s.outcome.skipped?.[id] ?? null;
function step(s: S, type: string, ps: readonly string[], params: Record<string, unknown>): { s: S; id: string } {
  const id = nextId(scene(s), "s");
  const out = run(s, { type: "addStep", step: { id, type, parts: ps, params } } as never);
  if (!scene(out).steps.some((x: Any) => x.id === id) || broke(out, id)) throw new Skip(`${type} not made: ${broke(out, id) ?? out.message}`);
  return { s: out, id };
}
interface Fig { lines: Any[]; corners: Any[] }
function rectOn(s: S, plane: Any, a: V3, b: V3, eu: V3 = [1, 0, 0], ev: V3 = [0, 1, 0]): { s: S; fig: Fig } {
  const r = drawRectangle(scene(s), plane, a, b, eu, ev);
  const out = run(s, r.command);
  const corners = [...new Set(r.lines.flatMap((l: Any) => { const p = scene(out).parts[l] as Any; return p ? [p.a, p.b] : []; }))];
  if (!corners.length) throw new Skip(`not drawn: ${out.message}`);
  return { s: out, fig: { lines: r.lines, corners } };
}
function circleOn(s: S, plane: Any, c: V3, radius: number): { s: S; circle: Any; centre: Any } {
  const k = drawCircle(scene(s), plane, c, radius);
  return { s: run(s, k.command), circle: k.circle, centre: k.centre };
}
/** A sketch on the body's face at height `z`: the session with the sketch begun, and the plane. */
function onTop(s: S, z: number): { s: S; plane: Any } {
  const f = flatAt(s, 2, z)[0];
  if (!f) throw new Skip("no top face");
  const on = planeForDrawing(scene(s), f.ref), at = { ...s, sketchNow: null };
  return { s: on.command ? run(at, on.command) : at, plane: on.plane };
}
/** A plane of its own across Z (it does not follow the body). */
function planeAt(s: S, z: number): { s: S; plane: Any } {
  const ref = drawnRef(nextId(scene(s), "p"));
  return { s: run({ ...s, sketchNow: null }, { type: "addPart", part: { ref, kind: "plane", origin: "drawn", plane: null, movable: true, at: [0, 0, z], u: [1, 0, 0], v: [0, 1, 0] } } as never), plane: ref };
}
/** A rectangle in plan, extruded: on the top face at `z` when `onFace`, else on the ground. */
function box(s: S, x0: number, y0: number, x1: number, y1: number, depth: number, mode?: string, onFace?: number): { s: S; id: string; fig: Fig } {
  const on = onFace === undefined ? { s: { ...s, sketchNow: null }, plane: XY } : onTop(s, onFace);
  const z = onFace ?? 0;
  const r = rectOn(on.s, on.plane, [x0, y0, z], [x1, y1, z]);
  const st = step(r.s, "extrude", r.fig.lines, { depth, ...(mode ? { mode } : {}) });
  return { ...st, fig: r.fig };
}
/** The corners of a figure that are at `from` along `k`, put at `to`. */
function shift(s: S, fig: Fig, k: 0 | 1, pick: (v: number) => number): S {
  return run(s, { type: "batch", commands: fig.corners.map((ref) => { const at = [...(scene(s).parts[ref] as Any).at] as V3; at[k] = pick(at[k]); return { type: "movePart", ref, to: at }; }) } as never, { watchAll: true });
}
const slide = (s: S, fig: Fig, by: number) => shift(s, fig, 0, (x) => x + by);
/** The base's sketch made `w` wide. */
const widen = (s: S, fig: Fig, from: number, w: number) => shift(s, fig, 0, (x) => (Math.abs(x - from) < 0.01 ? w : x));
const setParams = (s: S, id: string, params: Record<string, unknown>) => run(s, { type: "setStepParams", id, params } as never, { watchAll: true });
const removeStep = (s: S, id: string) => run(s, { type: "removeStep", id } as never, { watchAll: true });
const suppress = (s: S, id: string, on: boolean) => run(s, { type: "suppressStep", id, on } as never, { watchAll: true });
/** Where in the command list the step `id` is added. */
function commandOf(s: S, id: string): number {
  const has = (c: Any): boolean => (c.type === "batch" ? c.commands.some(has) : c.type === "addStep" && c.step.id === id);
  return s.history.commands.findIndex(has);
}
/** Something made in History just before the step `id`. */
function insert(s: S, id: string | number, make: (s: S) => S): S {
  const at = typeof id === "number" ? id : commandOf(s, id);
  if (at < 0) throw new Skip("no place in History");
  let t = toggleInserting(goToCursor(s, at));
  if (!t.history.inserting) t = toggleInserting(t);
  t = make({ ...t, sketchNow: null });
  t = goToCursor(t, t.history.commands.length);
  return t.history.inserting ? toggleInserting(t) : t;
}

/** What the app says after an edit, or null. `prior` is the session before: a mark that stood there already still stands, and still counts. */
function said(s: S): string | null {
  const o = s.outcome, out: string[] = [];
  for (const [k, v] of Object.entries(o.errors ?? {})) out.push(`error ${k}: ${v}`);
  for (const [k, v] of Object.entries(o.skipped ?? {})) out.push(`left out ${k}: ${v}`);
  for (const [k, v] of Object.entries(o.doubts ?? {})) out.push(`? ${k}: ${v}`);
  for (const [k, v] of Object.entries(o.adrift ?? {})) out.push(`adrift ${k}: ${v}`);
  if (o.lost?.length) out.push("lost");
  if (s.message) out.push(`message: ${s.message}`);
  return out.length ? out.join("; ") : null;
}
type State = "ok" | "wrong" | "lost";
const classOf = (state: State, told: string | null): Class => (told ? (state === "ok" ? "false alarm" : "told") : state === "ok" ? "right" : state === "lost" ? "silently lost" : "silent wrong");
const verdict = (kind: string, edit: string, n: number, state: State, why: string, told: string | null): Verdict => ({ kind, edit, step: n, class: classOf(state, told), why: `${why}${told ? ` | told: ${told}` : ""}` });

/** The edits of a seed, one after another; one the app does not take ends the seed. */
function edits(out: FamilyResult, s: S, list: { type: string; words: string; go: (s: S) => S }[], judge: (s: S, type: string, n: number, told: string | null) => Verdict[]): void {
  let n = 0;
  for (const e of list) {
    n++;
    out.words.push(`edit ${n}: ${e.words}`);
    const next = e.go({ ...s, message: null });
    if (next.history === s.history) { out.notes.push(`edit not taken (${e.type}): ${next.message}`); return; }
    s = next;
    out.verdicts.push(...judge(s, e.type, n, said(s)));
  }
}

// ---------- alike ----------

const H = 10, D = 30;

/** Equal slots, evenly spaced, leave pieces of the top that look alike. */
function alikeSlots(out: FamilyResult, r: R): void {
  const n = r.between(2, 3), gap = r.between(10, 14), w = r.between(3, 5), deep = r.between(3, 5);
  const W = (n + 1) * gap + n * w;
  let s = fresh();
  const base = box(s, 0, 0, W, D, H);
  s = base.s;
  const slots: { key: string; x: number; w: number; fig: Fig; id: string; on: boolean }[] = [];
  for (let i = 0; i < n; i++) {
    const x = gap + i * (gap + w);
    const c = box(s, x, -2, x + w, D + 2, -deep, "cut", H);
    s = c.s;
    slots.push({ key: `S${i + 1}`, x, w, fig: c.fig, id: c.id, on: true });
  }
  let width = W, turned = false;
  const pieces = () => {
    const cuts = slots.filter((q) => q.on).sort((a, b) => a.x - b.x);
    const res: { lo: number; hi: number; l: string; rr: string }[] = [];
    let lo = 0, l = "start";
    for (const c of cuts) { res.push({ lo, hi: c.x, l, rr: c.key }); lo = c.x + c.w; l = c.key; }
    res.push({ lo, hi: width, l, rr: "end" });
    return res;
  };
  const at = r.between(0, n), pick = pieces()[at]!;
  const ref = r.pick(["push", "push", "hollow", "boss", "fillet"] as const);
  out.sub = ref;
  out.words.push(`block ${W}x${D}x${H}; ${n} slots ${w} wide, ${deep} deep, right across, at x = ${slots.map((q) => q.x)}`, `${ref} on the top piece ${at + 1} of ${n + 1} (x ${pick.lo}..${pick.hi})`);
  const top = flatAt(s, 2, H).find((f) => Math.abs(span(f, 0)[0] - pick.lo) < 0.01);
  if (!top) throw new Skip("the piece's face was not found");
  let refStep = "", boss: string | null = null, drawnFrom = -1;
  const opStep = (sel: Any[], kind: "pushpull" | "hollow" | "edge", value: number) => {
    const o = startOp(scene(s), sel, kind);
    if (!o.ok) throw new Skip(o.why);
    const had = scene(s).steps.length;
    const done = runOp(s, kind === "pushpull" ? { ...o.op, value, typed: "", noEdit: true } : { ...o.op, value, typed: String(value) });
    if (!done || scene(done.session).steps.length !== had + 1) throw new Skip(`the step was not made: ${done?.session.message ?? ""}`);
    s = done.session;
    refStep = scene(s).steps.at(-1)!.id;
    if (broke(s, refStep)) throw new Skip(broke(s, refStep)!);
  };
  if (ref === "push") opStep([top.ref], "pushpull", 3);
  else if (ref === "hollow") opStep([top.ref], "hollow", 1);
  else if (ref === "fillet") {
    const get = (q: Any) => (scene(s).parts[q] as Any).at as V3;
    const edge = parts(s).find((p) => p.kind === "line" && p.origin === "body" && !p.mid && !p.circle && [get(p.a), get(p.b)].every((q) => Math.abs(q[1]) < 1e-3 && Math.abs(q[2] - H) < 1e-3 && q[0] > pick.lo - 1e-3 && q[0] < pick.hi + 1e-3) && Math.abs(Math.abs(get(p.b)[0] - get(p.a)[0]) - (pick.hi - pick.lo)) < 1e-3);
    if (!edge) throw new Skip("no edge");
    opStep([edge.ref], "edge", 1);
  } else {
    drawnFrom = s.history.cursor;
    const pd = planeForDrawing(scene(s), top.ref);
    let t: S = { ...s, sketchNow: null };
    if (pd.command) t = run(t, pd.command);
    const rc = rectOn(t, pd.plane, [pick.lo + 2, 10, H], [pick.hi - 2, 20, H]);
    const had = bodies(rc.s).map((b) => b.id);
    const st = step(rc.s, "extrude", rc.fig.lines, { depth: 2, mode: "new" });
    s = st.s;
    refStep = st.id;
    boss = bodies(s).find((b) => !had.includes(b.id))?.id ?? null;
    if (!boss) throw new Skip("no boss body");
  }

  /** where the pick's effect is, as stretches of x, read off the body */
  const found = (t: S): [number, number][] => {
    if (ref === "push") return flatAt(t, 2, H + 3).map((f) => span(f, 0));
    if (ref === "boss") { const b = bodies(t).find((q) => q.id === boss); return b ? [[b.bbox.min[0], b.bbox.max[0]]] : []; }
    return pieces().filter((p) => p.hi - p.lo > 2.5 && (ref === "hollow" ? !inside(t, [(shapeAt(p)[0] + shapeAt(p)[1]) / 2 + 0.013, D / 2 + 0.017, H - 0.5]) : !inside(t, [(shapeAt(p)[0] + shapeAt(p)[1]) / 2 + 0.013, turned ? D - 0.11 : 0.11, H - 0.13]))).map((p) => shapeAt(p));
  };
  const shapeAt = (p: { lo: number; hi: number }): [number, number] => (turned ? [width - p.hi, width - p.lo] : [p.lo, p.hi]);
  const over = (a: [number, number], b: [number, number]) => Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > 0.5;
  /** the pieces (by their index now) that hold what was picked: the piece with the same walls, or those that lie within where it was bounded by the walls still there */
  const meant = (): { lo: number; hi: number }[] => {
    const now = pieces();
    const cuts = slots.filter((q) => q.on);
    const l = cuts.find((q) => q.key === pick.l), rr = cuts.find((q) => q.key === pick.rr);
    const order = slots.map((q) => q.key);
    const lo = l ? l.x + l.w : (() => { const k = pick.l === "start" ? -1 : order.indexOf(pick.l); const before = cuts.filter((q) => order.indexOf(q.key) < k && order.indexOf(q.key) >= 0); return before.length ? Math.max(...before.map((q) => q.x + q.w)) : 0; })();
    const hi = rr ? rr.x : (() => { const k = pick.rr === "end" ? 99 : order.indexOf(pick.rr); const after = cuts.filter((q) => order.indexOf(q.key) > k && order.indexOf(q.key) >= 0); return after.length ? Math.min(...after.map((q) => q.x)) : width; })();
    return now.filter((p) => p.lo >= lo - 1e-6 && p.hi <= hi + 1e-6);
  };
  const judge = (t: S, type: string, k: number, told: string | null): Verdict[] => {
    const want = meant().map(shapeAt), got = found(t);
    let state: State;
    if (!got.length) state = "lost";
    else {
      const stray = got.filter((g) => !want.some((q) => over(g, q)));
      // (one piece is enough where a slot added inside divided it and only one can hold a sketch or a round; push and hollow take both, `dec_split_face_both_pieces`)
      const missed = ref === "push" || ref === "hollow" ? want.filter((q) => q[1] - q[0] > 2.5 && !got.some((g) => over(g, q))) : [];
      state = stray.length || missed.length ? "wrong" : "ok";
    }
    return [verdict(ref, type, k, state, `meant x ${want.map((q) => q.map((v) => v.toFixed(1)).join("..")).join(", ")}; got ${got.map((q) => q.map((v) => v.toFixed(1)).join("..")).join(", ") || "nothing"}`, told)];
  };
  const v0 = judge(s, "made", 0, null)[0]!;
  if (v0.class !== "right") throw new Skip(`not right as made: ${v0.why}`);

  type E = { type: string; words: string; go: (s: S) => S };
  const list: E[] = [];
  const kinds = r.pick(["move-small", "move-far", "resize", "add-slot", "remove-slot", "turn", "turn", "mirror-self", "move-all"] as const);
  const second = r.chance(0.35) ? r.pick(["move-small", "resize", "move-far"] as const) : null;
  const moveSlot = (i: number, by: number): E | null => {
    const q = slots[i]!;
    const others = slots.filter((o) => o !== q && o.on);
    const lo = Math.max(2, ...others.filter((o) => o.x < q.x).map((o) => o.x + o.w + 2)), hi = Math.min(width - 2, ...others.filter((o) => o.x > q.x).map((o) => o.x - 2)) - q.w;
    const to = Math.max(lo, Math.min(hi, q.x + by));
    if (Math.abs(to - q.x) < 0.5) return null;
    const d = to - q.x;
    return { type: Math.abs(by) > 5 ? "move far" : "move", words: `move slot ${q.key} by ${d} in x`, go: (t) => { q.x += d; return slide(t, q.fig, d); } };
  };
  // (a mirror of the body on itself stays the same solid only while the slots stay even, so it is the only edit)
  for (const kind of [kinds, kinds === "mirror-self" ? null : second]) {
    if (!kind) continue;
    const i = r.int(slots.length);
    let e: E | null = null;
    if (kind === "move-small") e = moveSlot(i, r.pick([-3, -2, 2, 3]));
    else if (kind === "move-far") e = moveSlot(i, r.pick([-30, -12, -8, 8, 12, 30]));
    else if (kind === "move-all") { const by = r.pick([-6, -4, 4, 6]); e = { type: "move all", words: `move every slot by ${by} in x`, go: (t) => slots.reduce((u, q) => { if (!q.on) return u; q.x += by; return slide(u, q.fig, by); }, t) }; }
    else if (kind === "resize") {
      const by = r.pick([-6, -4, 6, 14, 30]);
      e = { type: "resize", words: `make the block ${width + by} wide`, go: (t) => { const from = width; if (slots.some((q) => q.on && q.x + q.w > from + by - 2) || turned) return t; width = from + by; return widen(t, base.fig, from, width); } };
    } else if (kind === "add-slot") {
      const p = r.pick(pieces().filter((q) => q.hi - q.lo >= 8));
      if (p && !turned) {
        const x = Math.round(p.lo + r.between(2, Math.floor(p.hi - p.lo) - w - 2));
        if (x > p.lo + 1 && x + w < p.hi - 1) e = { type: "add slot", words: `put a slot ${w} wide at x = ${x} before the ${ref} in History`, go: (t) => insert(t, refStep, (u) => { const c = box(u, x, -2, x + w, D + 2, -deep, "cut", H); slots.push({ key: `N${slots.length}`, x, w, fig: c.fig, id: c.id, on: true }); return c.s; }) };
      }
    } else if (kind === "remove-slot") {
      const q = slots[i]!;
      if (q.on) e = { type: "remove slot", words: `delete the slot ${q.key}`, go: (t) => { q.on = false; return removeStep(t, q.id); } };
    } else if (kind === "turn") {
      e = { type: "turn 180", words: `turn the body 180 about Z, before the ${ref} in History`, go: (t) => insert(t, drawnFrom >= 0 ? drawnFrom : refStep, (u) => { turned = !turned; return step(u, "rotate", [bodies(u)[0]!.ref], { axis: 2, value: 180 }).s; }) };
    } else e = { type: "mirror on itself", words: `mirror the body across its own middle plane x = ${width / 2} (the same solid), before the ${ref} in History`, go: (t) => insert(t, drawnFrom >= 0 ? drawnFrom : refStep, (u) => step(u, "pattern", [bodies(u)[0]!.ref], { mode: "mirror", px: width / 2, py: 0, pz: 0, nx: 1, ny: 0, nz: 0 }).s) };
    if (e) list.push(e);
  }
  edits(out, s, list, judge);
}

/** A ring cut by equal round holes across it: the pieces have the same faces beside them. */
function alikeRing(out: FamilyResult, r: R): void {
  const n = r.between(2, 3), through = r.chance(0.3), depth = through ? H : r.between(3, 6), hole = r.between(5, 7);
  const ring = (a: number, z = H): V3 => [25 * Math.cos((a * Math.PI) / 180), 25 * Math.sin((a * Math.PI) / 180), z];
  // (no push here: a piece of a ring's face cannot be pushed by itself, and with `noEdit` seed 33's part did not come back)
  const ref = through ? r.pick(["name", "move"] as const) : ("hollow" as const);
  out.sub = `ring ${ref}`;
  let s = fresh();
  const c = circleOn(s, XY, [0, 0, 0], 30);
  s = step(c.s, "extrude", [c.circle], { depth: H }).s;
  const cutc = (t: S, centre: V3, radius: number, d: number) => { const on = onTop(t, H); const k = circleOn(on.s, on.plane, centre, radius); return { ...step(k.s, "extrude", [k.circle], { depth: -d, mode: "cut" }), centre: k.centre }; };
  s = cutc(s, [0, 0, H], 20, H).s;
  const holes: { a: number; centre: Any; id: string }[] = [];
  for (let i = 0; i < n; i++) { const a = (i * 360) / n; const h = cutc(s, ring(a), hole, depth); s = h.s; holes.push({ a, centre: h.centre, id: h.id }); }
  let rot = 0;
  const norm = (a: number) => ((a % 360) + 360) % 360;
  const angleGap = (x: number, y: number) => Math.abs(norm(x - y + 180) - 180);
  /** the pieces: from each hole to the next one around */
  const pieces = () => {
    const hs = [...holes].sort((a, b) => norm(a.a) - norm(b.a));
    return hs.map((h, i) => { const next = hs[(i + 1) % hs.length]!; const w = norm(next.a - h.a) || 360; return { from: h.id, mid: norm(h.a + w / 2 + rot), width: w }; });
  };
  const at = r.int(n), pick = pieces()[at]!.from;
  out.words.push(`a ring r 20..30, ${H} high; ${n} holes r ${hole} across it, ${depth} deep, ${360 / n} degrees apart`, `${ref} on the piece at ${pieces()[at]!.mid} degrees`);
  const centreOf = (q: V3[]) => { const x = q.reduce((a, p) => a + p[0], 0) / q.length, y = q.reduce((a, p) => a + p[1], 0) / q.length; return norm((Math.atan2(y, x) * 180) / Math.PI); };
  /** the middle angle of a face or body: the direction of the mean of its points */
  const angleOf = (p: Any) => centreOf(points(p));
  const nearest = (a: number) => [...pieces()].sort((x, y) => angleGap(x.mid, a) - angleGap(y.mid, a))[0]!;
  let refStep = holes.at(-1)!.id, named = "";
  if (through) {
    if (bodies(s).length !== n) throw new Skip("not split");
  }
  const want = pieces()[at]!.mid;
  if (ref !== "hollow") {
    const b = bodies(s).find((q) => nearest(angleOfBody(q)).from === pick);
    if (!b) throw new Skip("no body");
    if (ref === "name") { s = run(s, { type: "rename", id: b.id, name: "Picked" } as never); named = "Picked"; }
    else {
      const o = startOp(scene(s), [b.ref], "move");
      if (!o.ok) throw new Skip(o.why);
      const done = runOp(s, { ...o.op, axis: 2, value: 40, typed: "40" });
      if (!done) throw new Skip("no move");
      s = done.session;
      refStep = scene(s).steps.at(-1)!.id;
    }
  } else {
    const f = flatAt(s, 2, H).find((q) => angleGap(angleOf(q), want) < 20);
    if (!f) throw new Skip("no face of the piece");
    const o = startOp(scene(s), [f.ref], "hollow");
    if (!o.ok) throw new Skip(o.why);
    const had = scene(s).steps.length;
    const done = runOp(s, { ...o.op, value: 1, typed: "1" });
    if (!done || scene(done.session).steps.length !== had + 1) throw new Skip(`the step was not made: ${done?.session.message ?? ""}`);
    s = done.session;
    refStep = scene(s).steps.at(-1)!.id;
    if (broke(s, refStep)) throw new Skip(broke(s, refStep)!);
  }
  function angleOfBody(b: Any): number { return norm((Math.atan2((b.bbox.min[1] + b.bbox.max[1]) / 2, (b.bbox.min[0] + b.bbox.max[0]) / 2) * 180) / Math.PI); }
  const found = (t: S): number[] => {
    if (ref === "name") return bodies(t).filter((b) => scene(t).names?.[b.id] === named).map(angleOfBody);
    if (ref === "move") return bodies(t).filter((b) => b.bbox.min[2] > 20).map(angleOfBody);
    // (a hollow is open where the middle of the piece, just under the top, is empty)
    return pieces().filter((p) => !inside(t, ring(p.mid + 0.37, H - 0.5))).map((p) => p.mid);
  };
  const judge = (t: S, type: string, k: number, told: string | null): Verdict[] => {
    const w = pieces().find((p) => p.from === pick)!.mid, got = found(t);
    const state: State = !got.length ? "lost" : got.every((a) => angleGap(a, w) < 25) ? "ok" : "wrong";
    return [verdict(`ring ${ref}`, type, k, state, `meant at ${w.toFixed(0)} degrees; got ${got.map((a) => a.toFixed(0)).join(", ") || "nothing"}`, told)];
  };
  const v0 = judge(s, "made", 0, null)[0]!;
  if (v0.class !== "right") throw new Skip(`not right as made: ${v0.why}`);
  const move = (which: number[], by: number) => ({ type: which.length > 1 ? "turn holes" : "move one hole", words: `move ${which.length > 1 ? "every hole" : "one hole"} ${by} degrees along the ring`, go: (t: S) => which.reduce((u, i) => { const h = holes[i]!; h.a += by; return run(u, { type: "movePart", ref: h.centre, to: ring(h.a) } as never, { watchAll: true }); }, t) });
  const list: { type: string; words: string; go: (s: S) => S }[] = [];
  const kind = r.pick(["turn-holes", "turn-holes", "one", "turn-body"] as const);
  if (kind === "turn-holes") list.push(move(holes.map((_, i) => i), r.pick([10, -20, 70, 150, 180 / n, 360 / n, 200])));
  else if (kind === "one") list.push(move([r.int(n)], r.pick([-40, -20, 20, 40])));
  else {
    const value = r.pick([90, 180, 360 / n, 37]);
    list.push({ type: "turn body", words: `turn the body ${value} about Z, before the ${ref === "name" ? "last hole" : ref} in History`, go: (t) => insert(t, refStep, (u) => { rot += value; return step(u, "rotate", [bodies(u)[0]!.ref], { axis: 2, value }).s; }) });
  }
  if (r.chance(0.3)) list.push(move(holes.map((_, i) => i), r.pick([15, -30])));
  edits(out, s, list, judge);
}

// ---------- partial ----------

type Fit = "full" | "partial" | "gone";
/** How a rectangle in plan lies on a block W wide, less the notches. */
function fit(x0: number, y0: number, x1: number, y1: number, W: number, notches: [number, number, number, number][]): Fit {
  const cl = (a: number, b: number, c: number, d: number) => Math.max(0, Math.min(b, d) - Math.max(a, c));
  const area = (x1 - x0) * (y1 - y0);
  let on = cl(x0, x1, 0, W) * cl(y0, y1, 0, D);
  for (const [a, b, c, d] of notches) on -= cl(Math.max(x0, 0), Math.min(x1, W), a, c) * cl(y0, y1, b, d);
  return on < 1e-6 ? "gone" : on > area - 1e-6 ? "full" : "partial";
}

function partial(out: FamilyResult, r: R): void {
  const sub = r.pick(["repeat", "repeat", "mirror", "loft", "sweep", "flush", "lower", "buried"] as const);
  out.sub = sub;
  let W = 60;
  let s = fresh();
  const base = box(s, 0, 0, W, D, H);
  s = base.s;
  const notches: [number, number, number, number][] = [];
  /** the plan rectangles of the figures, each with how it lay as made */
  let figures: () => [number, number, number, number][];
  let zState: (() => Fit) | null = null;
  let featureStep = "";
  let height = H;
  if (sub === "repeat" || sub === "mirror") {
    const x = r.between(3, 8), y = r.between(8, 14), w = r.between(4, 7), d = r.between(6, 10), deep = r.between(2, 5);
    const c = box(s, x, y, x + w, y + d, -deep, "cut", H);
    s = c.s;
    if (sub === "repeat") {
      const n = r.between(3, 4), dx = r.between(12, 14);
      if (x + (n - 1) * dx + w > W - 1) throw new Skip("does not fit");
      const st = step(s, "pattern", [bodies(s)[0]!.ref], { mode: "linear", nx: n, dx, ny: 1, dy: 0, nz: 1, dz: 0, byPlace: 1, feature: c.id });
      s = st.s;
      featureStep = st.id;
      figures = () => Array.from({ length: n }, (_, i) => [x + i * dx, y, x + i * dx + w, y + d]);
      out.words.push(`block ${W}x${D}x${H}; a pocket ${w}x${d}, ${deep} deep, at (${x}, ${y}); Repeat of it ${n} times, ${dx} apart in x`);
    } else {
      const st = step(s, "pattern", [bodies(s)[0]!.ref], { mode: "mirror", px: W / 2, py: 0, pz: 0, nx: 1, ny: 0, nz: 0, feature: c.id });
      s = st.s;
      featureStep = st.id;
      const px = W / 2;
      figures = () => [[x, y, x + w, y + d], [2 * px - x - w, y, 2 * px - x, y + d]];
      out.words.push(`block ${W}x${D}x${H}; a pocket ${w}x${d}, ${deep} deep, at (${x}, ${y}); mirrored across x = ${px}`);
    }
  } else if (sub === "loft") {
    const a = r.between(8, 12), b = r.between(4, a - 2), k = r.between(3, 6), cx = W - r.between(8, 16), cy = r.between(10, 20);
    const on = onTop(s, H);
    const A = rectOn(on.s, on.plane, [cx - a / 2, cy - a / 2, H], [cx + a / 2, cy + a / 2, H]);
    const low = planeAt(A.s, H - k);
    const B = rectOn(low.s, low.plane, [cx - b / 2, cy - b / 2, H - k], [cx + b / 2, cy + b / 2, H - k]);
    const st = step(B.s, "loft", A.fig.lines, { ...figureParams([{ outer: A.fig.lines, holes: [] }, { outer: B.fig.lines, holes: [] }]), ruled: 1, mode: "cut" });
    s = st.s;
    featureStep = st.id;
    figures = () => [[cx - a / 2, cy - a / 2, cx + a / 2, cy + a / 2]];
    out.words.push(`block ${W}x${D}x${H}; a loft cut from a ${a} square on the top to a ${b} square ${k} lower, centred (${cx}, ${cy})`);
  } else if (sub === "sweep") {
    const cy = r.between(10, 20), from = r.between(4, 10), to = W - r.between(4, 12), wide = r.between(3, 6);
    const yz = worldRef("YZ"), xz = worldRef("XZ");
    const pr = rectOn({ ...s, sketchNow: null }, yz, [from, cy - wide / 2, H - 2], [from, cy + wide / 2, H + 2], [0, 1, 0], [0, 0, 1]);
    s = run({ ...pr.s, sketchNow: null }, { type: "batch", commands: [] } as never);
    void xz;
    const path = planeAt(s, H);
    const p = drawChain(scene(path.s), path.plane, [[from, cy, H], [to, cy, H]]);
    s = run(path.s, p.command);
    const st = step(s, "sweep", pr.fig.lines, { ...figureParams([{ outer: pr.fig.lines, holes: [] }]), path: p.lines.join(","), place: "path", mode: "cut" });
    s = st.s;
    featureStep = st.id;
    if (Math.abs(volume(s) - (W * D * H - (to - from) * wide * 2)) > 0.5) throw new Skip(`the groove is not as meant: ${volume(s)}`);
    figures = () => [[from, cy - wide / 2, to, cy + wide / 2]];
    out.words.push(`block ${W}x${D}x${H}; a sweep cut: a ${wide} x 4 shape carried along a line at y = ${cy}, z = ${H}, from x = ${from} to ${to}`);
  } else if (sub === "flush") {
    const w = r.between(8, 16), y = r.between(6, 12), d = r.between(6, 12), deep = r.between(2, 6);
    const c = box(s, W - w, y, W, y + d, -deep, "cut", H);
    s = c.s;
    featureStep = c.id;
    figures = () => [[W0 - w, y, W0, y + d]];
    out.words.push(`block ${W}x${D}x${H}; a pocket ${w}x${d}, ${deep} deep, flush with the right side`);
  } else {
    const x = r.between(10, 30), y = r.between(6, 12), w = r.between(6, 12), d = r.between(6, 12), k = sub === "lower" ? r.between(4, 6) : r.between(3, 5);
    const at = planeAt(s, H);
    const q = rectOn(at.s, at.plane, [x, y, H], [x + w, y + d, H]);
    const st = step(q.s, "extrude", q.fig.lines, { depth: sub === "lower" ? -k : k, mode: sub === "lower" ? "cut" : "add" });
    s = st.s;
    featureStep = st.id;
    figures = () => [[x, y, x + w, y + d]];
    // (as made: the cut goes down from the top face, the boss stands on it. A block made higher covers the cut over; one made lower leaves the boss standing apart)
    zState = () => (sub === "lower" ? (height === H ? "full" : height > H - k ? "partial" : "gone") : height === H ? "full" : height > H && height >= H + k ? "gone" : "partial");
    out.words.push(`block ${W}x${D}x${H}; on a plane of its own at z = ${H}, a ${w}x${d} figure at (${x}, ${y}) ${sub === "lower" ? `cut ${k} down` : `added ${k} up`}`);
  }
  const W0 = 60;
  const state = (): { s: Fit; why: string } => {
    if (zState) return { s: zState(), why: `the block is ${height} high` };
    const each = figures().map((f) => fit(...f, W, notches));
    const worst: Fit = each.every((e) => e === "full") ? "full" : each.every((e) => e === "gone") ? "gone" : "partial";
    return { s: each.includes("gone") && worst === "partial" && !each.includes("partial") ? "gone" : worst, why: `figures on the body: ${each.join(", ")}` };
  };
  if (state().s !== "full") throw new Skip("not full as made");
  const judge = (_t: S, type: string, k: number, told: string | null): Verdict[] => {
    const q = state();
    return [verdict(sub, type, k, q.s === "full" ? "ok" : q.s === "gone" ? "lost" : "wrong", q.why, told)];
  };
  const list: { type: string; words: string; go: (s: S) => S }[] = [];
  if (zState) {
    const by = sub === "lower" ? r.pick([-2, -4, -6, 3]) : r.pick([2, 4, 6, -3]);
    list.push({ type: by < 0 ? "lower block" : "raise block", words: `make the block ${H + by} high`, go: (t) => { height = H + by; return setParams(t, base.id, { depth: height }); } });
  } else {
    const kind = sub === "sweep" || sub === "loft" || sub === "repeat" || sub === "mirror" ? r.pick(["narrow", "narrow", "notch", "wide"] as const) : r.pick(["narrow", "narrow", "wide"] as const);
    if (kind === "narrow" || kind === "wide") {
      const to = kind === "wide" ? W0 + r.between(4, 12) : W0 - r.between(2, 30);
      list.push({ type: kind === "wide" ? "widen block" : "narrow block", words: `make the block ${to} wide`, go: (t) => { W = to; return widen(t, base.fig, W0, to); } });
    } else {
      const nx = r.between(20, 52), nw = r.between(3, 10), ny = r.between(8, 16);
      list.push({ type: "notch earlier", words: `put a notch ${nw} wide at x = ${nx}, y -3..${ny}, right through, before the ${sub} in History`, go: (t) => insert(t, featureStep, (u) => { notches.push([nx, 0, nx + nw, ny]); return box(u, nx, -3, nx + nw, ny, 40, "cut").s; }) });
    }
  }
  edits(out, s, list, judge);
}

// ---------- size ----------

function sizes(out: FamilyResult, r: R): void {
  const mode = r.pick(["fillet", "chamfer"] as const), when = r.pick(["before the cut", "after the cut", "cut put in before"] as const), through = r.chance(0.6);
  out.sub = `${mode}, ${when}`;
  const n = r.between(1, 2), gap = r.between(14, 20), w = r.between(3, 5), W = (n + 1) * gap + n * w, deep = through ? 40 : r.between(5, 7);
  let size = r.pick([1, 1.5, 2]);
  let s = fresh();
  const base = box(s, 0, 0, W, D, H);
  s = base.s;
  const slots: { x: number; fig: Fig; id: string }[] = [];
  const cut = (t: S): S => {
    for (let i = 0; i < n; i++) {
      const x = gap + i * (gap + w);
      const c = through ? box(t, x, -2, x + w, D + 2, 40, "cut") : box(t, x, -2, x + w, D + 2, -deep, "cut", H);
      t = c.s;
      slots.push({ x, fig: c.fig, id: c.id });
    }
    return t;
  };
  const pieceCount = n + 1;
  const pieces = () => { const xs = [0, ...[...slots].sort((a, b) => a.x - b.x).flatMap((q) => [q.x, q.x + w]), W]; return Array.from({ length: slots.length + 1 }, (_, i) => [xs[2 * i]!, xs[2 * i + 1]!] as [number, number]); };
  const at = r.int(pieceCount);
  const edgeOf = (t: S, lo: number, hi: number) => {
    const get = (q: Any) => (scene(t).parts[q] as Any).at as V3;
    return parts(t).find((p) => p.kind === "line" && p.origin === "body" && !p.mid && !p.circle && [get(p.a), get(p.b)].every((q) => Math.abs(q[1]) < 1e-3 && Math.abs(q[2] - H) < 1e-3 && q[0] > lo - 1e-3 && q[0] < hi + 1e-3) && Math.abs(Math.abs(get(p.b)[0] - get(p.a)[0]) - (hi - lo)) < 1e-3);
  };
  let refStep = "";
  const round = (t: S, lo: number, hi: number): S => {
    const e = edgeOf(t, lo, hi);
    if (!e) throw new Skip("no edge");
    const o = startOp(scene(t), [e.ref], "edge");
    if (!o.ok) throw new Skip(o.why);
    const v = mode === "fillet" ? size : -size;
    const done = runOp(t, { ...o.op, value: v, typed: String(v) });
    if (!done) throw new Skip("the tool made nothing");
    refStep = scene(done.session).steps.at(-1)!.id;
    if (broke(done.session, refStep)) throw new Skip(broke(done.session, refStep)!);
    return done.session;
  };
  if (when === "after the cut") { s = cut(s); const p = pieces()[at]!; s = round(s, p[0], p[1]); }
  else if (when === "before the cut") { s = round(s, 0, W); s = cut(s); }
  else { s = round(s, 0, W); s = insert(s, refStep, cut); }
  out.words.push(`block ${W}x${D}x${H}; ${n} ${through ? "through" : `${deep} deep`} slot(s) ${w} wide; ${mode} ${size} on the top front edge ${when === "after the cut" ? `of piece ${at + 1}` : "of the whole block"} (${when})`);
  /** the size found on the edge in the middle of a stretch: how far in from the corner the body begins, along the diagonal */
  const sizeAt = (t: S, x: number): number => {
    const k = mode === "fillet" ? 1 - Math.SQRT1_2 : 0.5;
    let lo = 0, hi = 4;
    if (inside(t, [x, 0.02, H - 0.02])) return 0;
    for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (inside(t, [x, m, H - m])) hi = m; else lo = m; }
    return hi / k;
  };
  /** what each piece should carry */
  let want: number[] = Array.from({ length: pieceCount }, (_, i) => (when === "after the cut" && i !== at ? 0 : size));
  const measure = (t: S) => pieces().map((p) => sizeAt(t, (p[0] + p[1]) / 2 + 0.013));
  const same = (got: number[], w2: number[]) => got.every((g, i) => Math.abs(g - w2[i]!) < 0.15);
  if (!same(measure(s), want)) throw new Skip(`not as meant when made: ${measure(s).map((v) => v.toFixed(2))} for ${want}`);
  const judge = (t: S, type: string, k: number, told: string | null): Verdict[] => {
    const got = measure(t);
    const state: State = same(got, want) ? "ok" : got.every((g, i) => !want[i] || g < 0.05) ? "lost" : "wrong";
    return [verdict(out.sub, type, k, state, `meant ${want.join(", ")} on the pieces from the left; got ${got.map((v) => v.toFixed(2)).join(", ")}`, told)];
  };
  const pick = when === "after the cut" ? at : r.int(pieceCount);
  const list: { type: string; words: string; go: (s: S) => S }[] = [];
  const how = r.pick(["pull", "pull", "step", "move"] as const);
  const to = r.pick([0.7, 2.6, 3].filter((v) => Math.abs(v - size) > 0.4));
  if (how === "move") {
    const by = r.pick([-4, -2, 3, 5]);
    list.push({ type: "move slot", words: `move the first slot by ${by}`, go: (t) => { const q = slots[0]!; q.x += by; return slide(t, q.fig, by); } });
  }
  if (how === "step") list.push({ type: "step number", words: `change the step's size to ${to} (all of it)`, go: (t) => { want = want.map((v) => (v ? to : 0)); const st = scene(t).steps.find((q: Any) => q.id === refStep)!; return setParams(t, refStep, { value: (Math.sign(Number(st.params.value)) || 1) * to }); } });
  else {
    // (a pull on the round face of one piece: what was picked is that piece's face)
    list.push({
      type: "pull on one piece", words: `Push/pull on the round face of piece ${pick + 1} until the size is ${to}`,
      go: (t) => {
        const p = pieces()[pick]!;
        const f = faces(t).find((q) => { const x = span(q, 0), y = span(q, 1), z = span(q, 2); return x[0] > p[0] - 1e-3 && x[1] < p[1] + 1e-3 && y[1] - y[0] > 0.1 && z[1] - z[0] > 0.1 && y[1] <= size + 1e-3 && z[0] >= H - size - 1e-3 && x[1] - x[0] > 1; });
        if (!f) return t;
        const o = startOp(scene(t), [f.ref], "pushpull");
        if (!o.ok) { out.notes.push(`pull refused: ${o.why}`); return t; }
        const v = o.op.value ?? null;
        void v;
        const step0 = scene(t).steps.find((q: Any) => q.id === refStep)!;
        const sign = Math.sign(Number(step0.params.value)) || 1;
        const done = runOp(t, { ...o.op, value: sign * to, typed: String(sign * to) });
        if (!done) return t;
        want = want.map((q, i) => (i === pick ? to : q));
        return done.session;
      },
    });
  }
  edits(out, s, list, judge);
}

// ---------- looks ----------

function looks(out: FamilyResult, r: R): void {
  const n = r.between(2, 3), oneStep = r.chance(0.3), equal = r.chance(0.6);
  const gaps = Array.from({ length: n + 1 }, () => r.between(10, 16));
  if (equal) gaps.fill(gaps[0]!);
  const w = r.between(3, 4), W = gaps.reduce((a, b) => a + b, 0) + n * w;
  out.sub = oneStep ? "one cut, several slots" : "a cut per slot";
  let s = fresh();
  const base = box(s, 0, 0, W, D, H);
  s = base.s;
  interface Slot { key: string; x: number; w: number; fig: Fig; id: string; on: boolean }
  const slots: Slot[] = [];
  let x = 0;
  const places = Array.from({ length: n }, (_, i) => { x += gaps[i]!; const at = x; x += w; return at; });
  if (oneStep) {
    let t: S = { ...s, sketchNow: null };
    const figs = places.map((p) => { const q = rectOn(t, XY, [p, -2, 0], [p + w, D + 2, 0]); t = q.s; return q.fig; });
    const st = step(t, "extrude", figs[0]!.lines, { depth: 40, mode: "cut", ...figureParams(figs.map((f) => ({ outer: f.lines, holes: [] }))) });
    s = st.s;
    places.forEach((p, i) => slots.push({ key: `S${i + 1}`, x: p, w, fig: figs[i]!, id: st.id, on: true }));
  } else for (const [i, p] of places.entries()) { const c = box(s, p, -2, p + w, D + 2, 40, "cut"); s = c.s; slots.push({ key: `S${i + 1}`, x: p, w, fig: c.fig, id: c.id, on: true }); }
  const width = W;
  /** the stretches of x with material: the block less the slots that are on */
  const regions = (): [number, number][] => {
    const cuts = slots.filter((q) => q.on).map((q) => [q.x, q.x + q.w] as [number, number]).sort((a, b) => a[0] - b[0]);
    const res: [number, number][] = [];
    let lo = 0;
    for (const [a, b] of cuts) { if (a > lo + 1e-6) res.push([lo, Math.min(a, width)]); lo = Math.max(lo, b); }
    if (width > lo + 1e-6) res.push([lo, width]);
    return res;
  };
  if (bodies(s).length !== n + 1) throw new Skip(`${bodies(s).length} bodies`);
  const orig = regions();
  const colour = (i: number) => `#0000${10 + i}`;
  for (const [i, reg] of orig.entries()) {
    const b = bodies(s).find((q) => Math.abs(q.bbox.min[0] - reg[0]) < 0.01)!;
    s = run(s, { type: "rename", id: b.id, name: `N${i + 1}` } as never);
    s = run(s, { type: "colorBodies", refs: [b.ref], color: colour(i) } as never);
  }
  let lifted = -1;
  if (r.chance(0.5)) {
    lifted = r.int(n + 1);
    const b = bodies(s).find((q) => Math.abs(q.bbox.min[0] - orig[lifted]![0]) < 0.01)!;
    const o = startOp(scene(s), [b.ref], "move");
    if (!o.ok) throw new Skip(o.why);
    const done = runOp(s, { ...o.op, axis: 2, value: 40, typed: "40" });
    if (!done) throw new Skip("no move");
    s = done.session;
  }
  out.words.push(`block ${W}x${D}x${H}; ${n} through slots ${w} wide at x = ${places} (${out.sub}); the ${n + 1} pieces named N1.. and coloured from the left${lifted >= 0 ? `; N${lifted + 1} moved up 40` : ""}`);
  const overlap = (a: [number, number], b: [number, number]) => Math.max(0, Math.min(a[1], b[1]) - Math.max(a[0], b[0]));
  const judge = (t: S, type: string, k: number, told: string | null): Verdict[] => {
    const now = regions(), bs = bodies(t);
    const rangeOf = (b: Any): [number, number] => [b.bbox.min[0], b.bbox.max[0]];
    const res: Verdict[] = [];
    /** an attribute of the piece i: where it is now */
    const check = (attr: string, i: number, holders: Any[], mergedKeeps: (b: Any) => boolean) => {
      const mine = now.filter((q) => overlap(q, orig[i]!) > 1);
      if (!mine.length) return; // (its material is gone)
      let state: State = "ok", why = `${attr} of N${i + 1} (x ${orig[i]!.join("..")})`;
      if (holders.length) {
        const stray = holders.filter((b) => overlap(rangeOf(b), orig[i]!) <= 1);
        if (stray.length) { state = "wrong"; why += ` is on x ${stray.map((b) => rangeOf(b).map((v: number) => v.toFixed(0)).join("..")).join(", ")}`; }
        else why += " is on its piece";
      } else {
        // (merged with another piece that keeps its own: only one of two can stay)
        const into = bs.filter((b) => mine.some((q) => overlap(rangeOf(b), q) > 1));
        const merged = into.some((b) => orig.filter((o) => overlap(rangeOf(b), o) > 1).length > 1 && mergedKeeps(b));
        if (merged) return void res.push(verdict(`${attr} (merged away)`, type, k, "lost", `${why}: its piece ran into another, which kept its own`, told));
        state = "lost";
        why += " is on no body";
      }
      res.push(verdict(attr, type, k, state, why, told));
    };
    for (let i = 0; i < orig.length; i++) {
      check("name", i, bs.filter((b) => scene(t).names?.[b.id] === `N${i + 1}`), (b) => !!scene(t).names?.[b.id]);
      check("colour", i, bs.filter((b) => scene(t).bodyColors?.[b.ref] === colour(i)), (b) => !!scene(t).bodyColors?.[b.ref]);
    }
    if (lifted >= 0) {
      const up = bs.filter((b) => b.bbox.min[2] > 20);
      const mine = now.filter((q) => overlap(q, orig[lifted]!) > 1);
      if (mine.length) {
        const stray = up.filter((b) => overlap(rangeOf(b), orig[lifted]!) <= 1);
        const state: State = stray.length ? "wrong" : up.length ? "ok" : "lost";
        const merged = state === "lost" && mine.some((q) => orig.filter((o) => overlap(q, o) > 1).length > 1);
        res.push(verdict(merged ? "move (merged away)" : "move", type, k, state, `the move of N${lifted + 1}: lifted bodies at x ${up.map((b) => rangeOf(b).map((v: number) => v.toFixed(0)).join("..")).join(", ") || "none"}`, told));
      }
    }
    return res;
  };
  if (judge(s, "made", 0, null).some((v) => v.class !== "right")) throw new Skip("not right as made");
  type E = { type: string; words: string; go: (s: S) => S };
  const list: E[] = [];
  const first = s;
  const moveStepId = lifted >= 0 ? scene(first).steps.at(-1)!.id : "";
  const kind = r.pick(["remove", "suppress", "suppress-back", "reorder", "insert", "move-slot", "move-slot-far", "insert"] as const);
  const q = r.pick(slots);
  const offAll = (id: string, on: boolean) => slots.filter((o) => o.id === id).forEach((o) => (o.on = !on));
  if (kind === "remove") list.push({ type: "remove cut", words: `delete the cut of slot ${q.key}`, go: (t) => { offAll(q.id, true); return removeStep(t, q.id); } });
  else if (kind === "suppress" || kind === "suppress-back") {
    list.push({ type: "suppress cut", words: `suppress the cut of slot ${q.key}`, go: (t) => { offAll(q.id, true); return suppress(t, q.id, true); } });
    if (kind === "suppress-back") list.push({ type: "suppress and back", words: "unsuppress it", go: (t) => { offAll(q.id, false); return suppress(t, q.id, false); } });
  } else if (kind === "reorder") {
    const ids = [...new Set(slots.map((o) => o.id))];
    if (ids.length > 1) {
      const a = r.int(ids.length - 1) + 1, b = r.int(a);
      list.push({ type: "reorder cuts", words: `drag the cut ${a + 1} above the cut ${b + 1} in History`, go: (t) => { const m = moveCommand(scene(t), ids[a]!, ids[b]!); if (!m.ok || !m.command) { out.notes.push("reorder refused"); return t; } return run(t, m.command, { watchAll: true }); } });
    }
  } else if (kind === "insert") {
    const i = r.int(orig.length), reg = orig[i]!;
    const nx = Math.round(reg[0] + r.between(2, Math.max(2, Math.floor(reg[1] - reg[0]) - w - 2)));
    const where = r.chance(0.6) ? slots[0]!.id : moveStepId;
    if (nx + w < reg[1] - 1 && where) list.push({ type: "cut put in early", words: `put another through slot at x = ${nx} before ${where === slots[0]!.id ? "the first cut" : "the Move"} in History`, go: (t) => insert(t, where, (u) => { const c = box(u, nx, -2, nx + w, D + 2, 40, "cut"); slots.push({ key: "X", x: nx, w, fig: c.fig, id: c.id, on: true }); return c.s; }) });
  } else {
    const far = kind === "move-slot-far";
    const i = r.int(slots.length), o = slots[i]!;
    const lo = i > 0 ? slots[i - 1]!.x + w + 2 : 2, hi = i < n - 1 ? slots[i + 1]!.x - w - 2 : W - w - 2;
    const to = Math.max(lo, Math.min(hi, o.x + (far ? r.pick([-20, -9, 9, 20]) : r.pick([-3, -1, 1, 3]))));
    if (to !== o.x) list.push({ type: far ? "move slot far" : "move slot", words: `move slot ${o.key} from x = ${o.x} to ${to}`, go: (t) => { const d = to - o.x; o.x = to; return slide(t, o.fig, d); } });
  }
  if (r.chance(0.3)) {
    const i = r.int(slots.length), o = slots[i]!, d = r.pick([-1, 1]);
    list.push({ type: "then move slot", words: `then move slot ${o.key} by ${d}`, go: (t) => { if (!o.on) return t; o.x += d; return slide(t, o.fig, d); } });
  }
  edits(out, s, list, judge);
}

// ---------- holepocket ----------

function holePocket(out: FamilyResult, r: R): void {
  const rr = r.between(4, 6), hx = r.between(20, 30), hy = 15, c = r.pick([0, 0.6, 0.9]);
  out.sub = c ? "pocket and rim chamfer" : "pocket";
  let s = fresh();
  const base = box(s, 0, 0, 60, D, H);
  s = base.s;
  const k = circleOn({ ...s, sketchNow: null }, XY, [hx, hy, 0], rr);
  const hole = step(k.s, "extrude", [k.circle], { depth: 100, mode: "cut" });
  s = hole.s;
  if (c) {
    const e = parts(s).find((p) => p.kind === "line" && p.circle && Math.abs(p.circle.radius - rr) < 1e-3 && Math.abs(p.circle.center[2] - H) < 1e-3);
    if (!e) throw new Skip("no rim");
    const o = startOp(scene(s), [e.ref], "edge");
    if (!o.ok) throw new Skip(o.why);
    const done = runOp(s, { ...o.op, value: -c, typed: String(-c) });
    if (!done || broke(done.session, scene(done.session).steps.at(-1)!.id)) throw new Skip("no chamfer");
    s = done.session;
  }
  const deep = r.between(3, 5), w = r.between(10, 14), d = r.between(8, 12);
  out.words.push(`block 60x${D}x${H}; a hole r ${rr} at (${hx}, ${hy}) through${c ? `; chamfer ${c} on its top rim` : ""}`);
  /** how the pocket's rectangle lies to the hole's circle */
  const how = (p: [number, number, number, number]): "clear" | "part" | "around" => {
    const [x0, y0, x1, y1] = p;
    const near = Math.hypot(Math.max(x0 - hx, 0, hx - x1), Math.max(y0 - hy, 0, hy - y1));
    if (near >= rr) return "clear";
    return x0 <= hx - rr && x1 >= hx + rr && y0 <= hy - rr && y1 >= hy + rr ? "around" : "part";
  };
  let pocket: [number, number, number, number] | null = null;
  const judge = (t: S, type: string, n: number, told: string | null): Verdict[] => {
    const res: Verdict[] = [];
    const now = pocket ? how(pocket) : "clear";
    // (a pocket made after the hole takes what it takes: that is the new step itself; one put before the hole changes what the hole, made before it, cuts)
    if (type === "pocket put in before the hole") res.push(verdict("pocket over hole", type, n, now === "part" ? "wrong" : "ok", `the pocket is ${now} of the hole`, told));
    else if (type === "pocket made after") res.push(verdict("later pocket", type, n, "ok", `the pocket is ${now} of the hole`, told));
    if (c) {
      // (the chamfer, looked for round the rim where the pocket is not)
      const zTop = (x: number, y: number) => (pocket && x > pocket[0] && x < pocket[2] && y > pocket[1] && y < pocket[3] ? H - deep : H);
      let want = 0, have = 0;
      for (let a = 0; a < 360; a += 20) {
        const rad = (a * Math.PI) / 180, x = hx + (rr + c * 0.25) * Math.cos(rad), y = hy + (rr + c * 0.25) * Math.sin(rad);
        if (zTop(x, y) !== H) continue;
        want++;
        if (!inside(t, [x, y, H - c * 0.25])) have++;
      }
      if (want) res.push(verdict("rim chamfer", type, n, have === want ? "ok" : have ? "wrong" : "lost", `the chamfer is at ${have} of ${want} places round the rim at the top face`, told));
    }
    return res;
  };
  const before = r.chance(0.7);
  const x0 = hx + r.pick([-w - rr - 2, -w - rr + 3, -w + 2, rr - 3, rr + 2, -Math.floor(w / 2)]), y0 = hy + r.pick([-rr + 2, -2, -d + rr - 2]);
  const p: [number, number, number, number] = [x0, y0, x0 + w, y0 + d];
  if (x0 < 1 || x0 + w > 59 || y0 < 1 || y0 + d > D - 1) throw new Skip("off the block");
  // (a side of the pocket that only touches the rim or the chamfer is left out: a point beside it cannot be told in or out from the triangles)
  if ([x0, x0 + w].some((v) => [hx - rr, hx + rr].some((q) => Math.abs(v - q) < c + 0.5)) || [y0, y0 + d].some((v) => [hy - rr, hy + rr].some((q) => Math.abs(v - q) < c + 0.5))) throw new Skip("a side only touches the hole");
  const list = before
    ? [{ type: "pocket put in before the hole", words: `put a pocket ${w}x${d}, ${deep} deep, at (${x0}, ${y0}) on the top, before the hole in History`, go: (t: S) => insert(t, hole.id, (u) => { pocket = p; return box(u, p[0], p[1], p[2], p[3], -deep, "cut", H).s; }) }]
    : [{ type: "pocket made after", words: `add a pocket ${w}x${d}, ${deep} deep, at (${x0}, ${y0}) on the top`, go: (t: S) => { pocket = p; return box(t, p[0], p[1], p[2], p[3], -deep, "cut", H).s; } }];
  edits(out, s, list, judge);
}

// ---------- running ----------

export function runFamily(family: Family, seed: number): FamilyResult {
  const out: FamilyResult = { family, seed, sub: "", words: [], verdicts: [], notes: [] };
  const r = rng(seed * 31 + FAMILIES.indexOf(family) * 7_000_003 + 17);
  try {
    if (family === "alike") (seed % 3 ? alikeSlots : alikeRing)(out, r);
    else if (family === "partial") partial(out, r);
    else if (family === "size") sizes(out, r);
    else if (family === "looks") looks(out, r);
    else holePocket(out, r);
  } catch (e) {
    if (e instanceof Skip) out.notes.push(`skipped: ${e.message}`);
    else out.crashed = e instanceof Error ? `${e.message}\n${(e.stack ?? "").split("\n").slice(1, 5).join("\n")}` : String(e);
  }
  return out;
}

const CLASSES: Class[] = ["right", "told", "false alarm", "silent wrong", "silently lost"];
function summary(results: FamilyResult[]): string {
  const row = (name: string, cells: (string | number)[]) => name.padEnd(44) + cells.map((c) => String(c).padStart(14)).join("");
  const out: string[] = [];
  for (const family of FAMILIES) {
    const rs = results.filter((x) => x.family === family);
    if (!rs.length) continue;
    const vs = rs.flatMap((x) => x.verdicts.map((v) => ({ ...v, seed: x.seed, size: x.verdicts.length })));
    out.push("", `family ${family}: ${rs.length} seeds, ${rs.filter((x) => x.verdicts.length).length} judged, ${rs.filter((x) => x.notes.some((n) => n.startsWith("skipped"))).length} skipped, ${rs.filter((x) => x.crashed).length} crashed`, row("judged thing", CLASSES));
    for (const k of [...new Set(vs.map((v) => v.kind))].sort()) out.push(row(k, CLASSES.map((c) => vs.filter((v) => v.kind === k && v.class === c).length)));
    out.push(row("all", CLASSES.map((c) => vs.filter((v) => v.class === c).length)));
    const bad = vs.filter((v) => v.class === "silent wrong" || v.class === "silently lost");
    const keys = [...new Set(bad.map((v) => `${v.class} | ${v.kind} | ${v.edit}`))].sort();
    for (const key of keys) {
      const mine = bad.filter((v) => `${v.class} | ${v.kind} | ${v.edit}` === key).sort((a, b) => a.step - b.step || a.seed - b.seed);
      out.push(`  ${key}: ${new Set(mine.map((v) => v.seed)).size} seeds: ${[...new Set(mine.map((v) => v.seed))].slice(0, 8).join(" ")}`);
    }
    const crashed = rs.filter((x) => x.crashed);
    if (crashed.length) out.push(`  crashed: ${crashed.slice(0, 8).map((x) => `${x.seed} (${x.crashed!.split("\n")[0]})`).join("; ")}`);
    const skips: Record<string, number> = {};
    for (const x of rs) for (const n of x.notes) if (n.startsWith("skipped")) { const k = `${x.sub}: ${n.slice(9, 60).replace(/[\d.,-]+/g, "#")}`; skips[k] = (skips[k] ?? 0) + 1; }
    if (Object.keys(skips).length) out.push(`  skipped: ${Object.entries(skips).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => `${n} x ${k}`).join("; ")}`);
  }
  return out.join("\n");
}

const PER_WORKER = 40;
const SEED_LIMIT_MS = 90_000;
const arg = (name: string): string | undefined => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? undefined : (process.argv[i + 1] ?? ""); };

export async function familyMain(): Promise<void> {
  await kernel.init();
  const asked = arg("family")!;
  const families: Family[] = asked === "all" ? [...FAMILIES] : (asked.split(",") as Family[]);
  if (families.some((f) => !FAMILIES.includes(f))) throw new Error(`--family: one of ${FAMILIES.join(", ")}, or all`);
  if (process.argv.includes("--family-worker")) {
    for await (const line of createInterface({ input: process.stdin })) {
      const [f, seed] = line.split(" ");
      process.stdout.write(`@@${JSON.stringify(runFamily(f as Family, Number(seed)))}\n`);
    }
    return;
  }
  if (arg("seed") !== undefined) {
    for (const f of families) {
      const x = runFamily(f, Number(arg("seed")));
      console.log(`Family ${f}, seed ${x.seed} (${x.sub})\n  ${x.words.join("\n  ")}`);
      for (const v of x.verdicts) console.log(`  after edit ${v.step}  ${v.kind.padEnd(22)} ${v.class.toUpperCase().padEnd(14)} ${v.why}`);
      for (const n of x.notes) console.log(`  note: ${n}`);
      if (x.crashed) console.log(`  CRASH: ${x.crashed}`);
    }
    return;
  }
  const [from, to] = (arg("seeds") ?? "1-100").split("-").map(Number) as [number, number?];
  const queue = families.flatMap((f) => Array.from({ length: (to ?? from) - from + 1 }, (_, i) => `${f} ${from + i}`));
  const results: FamilyResult[] = [];
  const script = fileURLToPath(new URL("../naming_stress.ts", import.meta.url));
  await Promise.all(Array.from({ length: Math.max(1, Number(arg("jobs") ?? 1)) }, () => new Promise<void>((done) => {
    let current: string | undefined;
    const start = () => {
      let served = 0, retire = false;
      const child = spawn(process.execPath, [script, "--family", asked, "--family-worker"], { stdio: ["pipe", "pipe", "ignore"] });
      const give = () => { retire = served++ >= PER_WORKER; current = retire ? undefined : queue.shift(); if (current === undefined) child.stdin.end(); else { watch(); child.stdin.write(`${current}\n`); } };
      // (a seed that does not come back is named, and its worker replaced)
      let timer: ReturnType<typeof setTimeout> | undefined;
      const watch = () => { clearTimeout(timer); timer = setTimeout(() => child.kill("SIGKILL"), SEED_LIMIT_MS); };
      createInterface({ input: child.stdout }).on("line", (line) => {
        if (!line.startsWith("@@")) return;
        clearTimeout(timer);
        results.push(JSON.parse(line.slice(2)));
        current = undefined;
        if (results.length % 50 === 0) console.error(`${results.length} seeds done`);
        give();
      });
      child.on("exit", (code) => {
        clearTimeout(timer);
        if (current === undefined) return retire && queue.length ? start() : done();
        const [f, seed] = current.split(" ");
        results.push({ family: f!, seed: Number(seed), sub: "", words: [], verdicts: [], notes: [], crashed: `the worker died or took over ${SEED_LIMIT_MS / 1000} s (${code})` });
        start();
      });
      give();
    };
    start();
  })));
  results.sort((a, b) => a.seed - b.seed);
  const file = arg("out");
  if (file) writeFileSync(file, JSON.stringify(results));
  console.log(summary(results));
}
