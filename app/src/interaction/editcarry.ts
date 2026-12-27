// A number of a step edited in History moves a body or a copy of it, and what is drawn on its faces goes with it (`dec_sketch_on_face_follows_body`): by the exact motion the numbers give, never by where a
// face seems to be. And what was over a face and is not after a change is found, so it can be said. Pure: scenes in, commands and answers out.
import type { Ref } from "../shared/ref.ts";
import { sameSide } from "./engine.ts";
import type { Plane } from "../operation/part.ts";
import { drawnRef } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { sub, dot } from "../math/vec.ts";
import { anglesOf } from "../math/rotation.ts";
import type { Scene, Step } from "../operation/scene.ts";
import { isSuppressed, nextId } from "../operation/scene.ts";
import type { Command } from "../operation/commands.ts";
import { apply } from "../operation/commands.ts";
import type { Rigid } from "../operation/frames.ts";
import { NONE, compose, inverse, motionOf, leftAlone } from "../operation/frames.ts";
import { placesOf, gridPlaces, featureOf } from "../operation/featurerepeat.ts";

/** The commands that change numbers of steps already made. */
const NUMBERS = new Set<string>(["setStepParams", "linkParam", "setParameter"]);
const listOf = (c: Command): Command[] => (c.type === "batch" ? c.commands.flatMap(listOf) : [c]);

type Drawn = Extract<Scene["parts"][Ref], { kind: "plane" }>;
/** The planes made from a face of the body that have a figure on them, each with its figure's parts. */
function facePlanes(scene: Scene): { plane: Drawn; figure: Ref[] }[] {
  const on = new Map<Ref, Ref[]>();
  for (const p of Object.values(scene.parts)) {
    if (p.origin !== "drawn" || !p.plane || !p.movable || (p.kind !== "corner" && p.kind !== "line" && p.kind !== "circle") || ("derived" in p && p.derived)) continue;
    const list = on.get(p.plane);
    if (list) list.push(p.ref);
    else on.set(p.plane, [p.ref]);
  }
  return [...on].flatMap(([ref, figure]) => { const pl = scene.parts[ref]; return pl?.kind === "plane" && pl.onBody === true && pl.face ? [{ plane: pl, figure }] : []; });
}

const stepId = (name: string): { id: string; tag: number | null; rest: string } | null => { const m = /^x_(s_[A-Za-z0-9]+)(?:_r(\d+))?:(.*)$/.exec(name); return m ? { id: m[1]!, tag: m[2] ? Number(m[2]) : null, rest: m[3]! } : null; };

/** The number of each copy of a repeat, in the order `placesOf` lists their places; null when they cannot be told (a path, or an older grid). */
function tagsOf(p: Step["params"]): number[] | null {
  if (p.mode === "path") return null;
  if (p.mode === "linear") return Number(p.byPlace) || (Number(p.ny ?? 1) <= 1 && Number(p.nz ?? 1) <= 1) ? gridPlaces(p) : null;
  return placesOf(p).map((_, k) => k + 1);
}

/** Where a face named `name` comes from: the step that made the surface it is on (before any repeat), and the repeat and number of the copy it is, if it is one. Null when that cannot be told. */
function originOf(steps: readonly Step[], name: string): { maker: number; copy: { at: number; tag: number } | null } | null {
  const head = stepId(name);
  if (!head) return null;
  const at = steps.findIndex((x) => x.id === head.id), st = steps[at];
  if (!st) return null;
  if (st.type !== "pattern") return { maker: at, copy: null };
  const feature = featureOf(st);
  if (feature) {
    const tags = tagsOf(st.params);
    if (!tags?.length) return null;
    const by = Number(st.params.byPlace ?? 0);
    const tag = head.tag ?? (!by ? tags[tags.length - 1]! : tags.includes(by) ? by : Math.min(...tags)); // (the copy that carries the step's own name, `graph.ts`)
    const maker = steps.findIndex((x) => x.id === feature);
    return maker < 0 ? null : { maker, copy: { at, tag } };
  }
  const copy = /^(x_.*)@(\d+)$/.exec(head.rest);
  if (!copy || copy[1]!.includes("@")) return null; // (a copy of a copy is not followed)
  const under = originOf(steps, copy[1]!);
  return under && !under.copy ? { maker: under.maker, copy: { at, tag: Number(copy[2]) } } : null;
}

/** Everything the steps from `from` on do to what is on that plane, in the two lists of steps: before the change and after it. Null when it cannot be told exactly. */
function motions(steps: readonly Step[], next: readonly Step[], from: number, origin: { maker: number; copy: { at: number; tag: number } | null }, body: string | undefined): [Rigid, Rigid] | null {
  let was = NONE, now = NONE;
  for (let i = from; i < steps.length; i++) {
    const a = steps[i]!, b = next.find((x) => x.id === a.id);
    if (!b) return null;
    if (isSuppressed(a)) continue;
    if (a.type === "combine" && i > origin.maker) return null;
    if (a.type === "pattern") {
      if (origin.copy?.at !== i) continue;
      const one = (p: Step["params"]): Rigid | null => { const k = tagsOf(p)?.indexOf(origin.copy!.tag) ?? -1; const pl = k < 0 ? null : placesOf(p)[k]; return pl ? { turn: pl.turn, shift: pl.shift, k: 1 } : null; };
      const x = one(a.params), y = one(b.params);
      if (!x || !y || a.params.mode !== b.params.mode || tagsOf(a.params)!.join() !== tagsOf(b.params)!.join()) return null;
      was = compose(was, x);
      now = compose(now, y);
      continue;
    }
    if (a.type !== "move" && a.type !== "rotate" && a.type !== "scale") continue;
    if (i < origin.maker || (a.parts.length && !a.parts.every((r) => r.startsWith("b/")))) continue;
    if (a.params.body) {
      if (origin.copy && i < origin.copy.at) return null; // (the move names the original's body, and the plane is on a copy)
      if (String(a.params.body) !== body) continue;
    } else if (body !== undefined && leftAlone(steps, a, body)) continue;
    const x = motionOf(a), y = motionOf(b);
    if (!x || !y) return null;
    was = compose(was, x);
    now = compose(now, y);
  }
  return [was, now];
}

const det = (m: Rigid["turn"]): number => m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
const still = (r: Rigid): boolean => Math.abs(r.k - 1) < 1e-9 && r.turn.every((v, i) => Math.abs(v - (i % 4 ? 0 : 1)) < 1e-9) && r.shift.every((v) => Math.abs(v) < 1e-7);

/**
 * The carrying that goes with a change of step numbers (`c`, typed, linked or through a parameter): every sketch drawn on a face that the changed numbers move is moved the same way (`transformFigure`), so it
 * is one command and one undo. A face moves when the surface it is on was made before the changed step, or by a feature whose own sketch is carried. Nothing is carried where the motion cannot be told exactly.
 */
export function carriedByEdit(scene: Scene, c: Command): Command[] {
  const list = listOf(c);
  if (!list.length || !list.every((x) => NUMBERS.has(x.type))) return [];
  const made = apply(scene, c);
  if (!made.ok) return [];
  const steps = scene.steps, next = made.value.steps;
  const moves = (st: Step): boolean => st.type === "move" || st.type === "rotate" || st.type === "scale" || st.type === "pattern";
  const from = steps.findIndex((st) => { const b = next.find((x) => x.id === st.id); return !!b && moves(st) && JSON.stringify(st.params) !== JSON.stringify(b.params); });
  if (from < 0) return [];
  const planes = facePlanes(scene);
  const known = new Map<Ref, Rigid | null>();
  /** How far the plane goes, or null when it stays or that cannot be told. */
  const deltaOf = (pl: Drawn, seen: Set<Ref>): Rigid | null => {
    const had = known.get(pl.ref);
    if (had !== undefined) return had;
    if (seen.has(pl.ref)) return null;
    seen.add(pl.ref);
    let out: Rigid | null = null;
    const origin = originOf(steps, pl.face!);
    if (origin) {
      // (made after the changed step from a sketch of its own: it moves only if that sketch is carried)
      const maker = steps[origin.maker]!;
      const drawn = maker.type === "extrude" || maker.type === "revolve" || maker.type === "loft" || maker.type === "sweep";
      const rides = origin.maker < from || !drawn || maker.parts.some((r) => { const p = scene.parts[r]; const q = p && "plane" in p && p.plane ? scene.parts[p.plane] : undefined; return q?.kind === "plane" && q.onBody === true && !!q.face && !!deltaOf(q, seen); });
      const both = rides ? motions(steps, next, from, origin, pl.body) : null;
      if (both) { const d = compose(inverse(both[0]), both[1]); if (!still(d) && det(d.turn) > 0) out = d; }
    }
    known.set(pl.ref, out);
    return out;
  };
  const base = nextId(scene, "p");
  const out: Command[] = [];
  const carried = new Set<Ref>();
  let bigger = 1;
  planes.forEach(({ plane, figure }, k) => {
    const d = deltaOf(plane, new Set());
    if (!d) return;
    const turns = anglesOf(d.turn).map((angle, axis) => ({ axis: axis as 0 | 1 | 2, angle })).filter((t) => Math.abs(t.angle) > 1e-9);
    out.push({ type: "transformFigure", parts: figure, plane: plane.ref, newPlane: drawnRef(`${base}.h${k}`), keepFace: true, turns, pivot: [0, 0, 0], translate: d.shift, ...(Math.abs(d.k - 1) > 1e-9 ? { scale: d.k } : {}) });
    if (Math.abs(d.k - 1) > 1e-9) { bigger = d.k; for (const r of figure) carried.add(r); }
  });
  // (a scale makes the sizes locked on a carried sketch bigger too, or the solver would stretch it back)
  if (carried.size) for (const r of scene.relations) if (r.value !== undefined && ["length", "distance", "diameter", "radius"].includes(r.kind) && r.parts.every((q) => { const p = scene.parts[q]; return carried.has(q) || (p?.kind === "line" && carried.has(p.a)); })) out.push({ type: "setRelationValue", id: r.id, value: r.value * bigger, ...(r.locked !== undefined ? { locked: r.locked } : {}) });
  return out;
}

/** A sketch that lies over the face it was drawn on, with where that face is. */
export interface OverFace { figure: Ref[]; face: number[] }

/** The box of the figure and of its face, both measured along the sketch plane's own directions, and the face's box in space. Null when the face is not there. */
function boxes(scene: Scene, figure: readonly Ref[]): { over: boolean; face: number[] } | null {
  const first = scene.parts[figure[0]!];
  const pl = first && "plane" in first && first.plane ? scene.parts[first.plane] : undefined;
  if (pl?.kind !== "plane" || !pl.face) return null;
  const mine = [Infinity, -Infinity, Infinity, -Infinity], face = [Infinity, -Infinity, Infinity, -Infinity], world = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  const put = (box: number[], p: Vec3, r = 0): void => { const d = sub(p, pl.at), a = dot(d, pl.u), b = dot(d, pl.v); box[0] = Math.min(box[0]!, a - r); box[1] = Math.max(box[1]!, a + r); box[2] = Math.min(box[2]!, b - r); box[3] = Math.max(box[3]!, b + r); };
  for (const r of figure) {
    const p = scene.parts[r];
    if (p?.kind === "corner") put(mine, p.at);
    else if (p?.kind === "circle") { const c = scene.parts[p.center]; if (c?.kind === "corner") put(mine, c.at, p.radius); }
  }
  // (of a face in pieces, the piece the sketch was drawn on, told by what bounds it: the name may be on another one now, `dec_split_face_both_pieces`)
  const flats = Object.values(scene.parts).filter((q): q is Plane => q.kind === "plane" && q.origin === "body" && !!q.mesh);
  const picked = pl.faceSide ? flats.filter((q) => sameSide(pl.faceSide, q.beside, pl.faceCuts) === "same") : [];
  const named = flats.filter((q) => (q.stable === pl.face || q.stableAlso?.includes(pl.face!) || q.stableOthers?.includes(pl.face!)) && sameSide(pl.faceSide, q.beside, pl.faceCuts) !== "other");
  for (const q of picked.length ? picked : named) {
    for (let i = 0; i + 2 < q.mesh!.length; i += 3) {
      const p: Vec3 = [q.mesh![i]!, q.mesh![i + 1]!, q.mesh![i + 2]!];
      put(face, p);
      p.forEach((v, k) => { world[k] = Math.min(world[k]!, v); world[k + 3] = Math.max(world[k + 3]!, v); });
    }
  }
  if (!(face[0]! <= face[1]!) || !(mine[0]! <= mine[1]!)) return null;
  const over = Math.min(mine[1]!, face[1]!) - Math.max(mine[0]!, face[0]!) > 1e-4 && Math.min(mine[3]!, face[3]!) - Math.max(mine[2]!, face[2]!) > 1e-4;
  return { over, face: world };
}

/** The sketches drawn on faces that lie over their face now. */
export function sketchesOverFaces(scene: Scene): OverFace[] {
  return facePlanes(scene).flatMap(({ figure }) => { const b = boxes(scene, figure); return b?.over ? [{ figure, face: b.face }] : []; });
}
/** Whether the box `a` lies inside the box `b`: the face only lost some of itself (a notch cut from it, a cut that reaches its rim), it did not go anywhere. */
const within = (a: readonly number[], b: readonly number[]): boolean => [0, 1, 2].every((k) => a[k]! >= b[k]! - 1e-3 && a[k + 3]! <= b[k + 3]! + 1e-3);
/** The parts of the sketches that were over their face and, the face having moved, are not now (compared before with after only: a figure drawn off the material on purpose is never told). */
export function sketchesLeftBehind(before: readonly OverFace[], now: Scene): Ref[] {
  return before.flatMap((w) => { const b = boxes(now, w.figure); return b && !b.over && !within(b.face, w.face) ? w.figure : []; });
}
