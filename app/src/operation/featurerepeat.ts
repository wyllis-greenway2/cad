// A repeat or a mirror of one feature (`dec_feature_feature_repeat`, `in_2703`, `in_2704` F8: "couldn't we reuse our already existing repeat patterns for when a feature is selected?"). It is the Repeat
// step that exists (`Step.type` "pattern", with its mode and its numbers, `dec_repeat_parameters`) with one word more: `feature`, the id of the step that is repeated. A repeat step with no such word
// repeats the body, as every one made before this does, so a file from before reads as it did and the file's version does not change.
// First build: the feature is one extrusion that adds to a body or cuts it. The copies are made by applying that extrusion's own tool again at each place (`compiler/graph.ts`), so a cut that is kept
// through (`dec_feature_through_cut`) is kept through at every place. Pure: no kernel, no browser.
import type { Vec3 } from "../math/vec.ts";
import { about, aboutDir, then } from "../math/rotation.ts";
import type { Mat3 } from "../math/rotation.ts";
import type { Scene, Step } from "./scene.ts";
import { isSuppressed } from "./scene.ts";
import { placements, MOST } from "./repeat.ts";
import type { Rigid } from "./frames.ts";
import { NONE, compose, motionOf, leftAlone } from "./frames.ts";

/** The feature a repeat step repeats (the id of its step), or null for a repeat of the body. An empty word is none: a repeat opened again and switched back to the whole body. */
export const featureOf = (st: Pick<Step, "type" | "params">): string | null => (st.type === "pattern" && typeof st.params.feature === "string" && st.params.feature ? st.params.feature : null);

/** The plain name of a kind of step, for the sentence that says it cannot be repeated on its own yet. */
const KIND_WORDS: Partial<Record<Step["type"], string>> = {
  pushPull: "a push / pull of a face", edgeMod: "a fillet or chamfer", revolve: "a revolve", loft: "a loft", sweep: "a sweep", hollow: "a hollow", split: "a split", move: "a move", rotate: "a turn", scale: "a scale",
  pattern: "a repeat", combine: "a Boolean", reshape: "a reshaped part of a body", import: "an imported body", importMesh: "an imported mesh", delete: "a delete",
};
/** What can be repeated on its own so far, said after every refusal. */
export const FEATURE_CAN = "only an extrusion that adds to a body or cuts it can be repeated on its own so far";

/** Did this step make the body it is on (so repeating "it" is repeating the body)? An extrusion that says it is a piece of its own, or the first thing made. */
export function madeItsBody(scene: Scene, id: string): boolean {
  const at = scene.steps.findIndex((x) => x.id === id);
  const st = scene.steps[at];
  if (!st) return false;
  if (st.params.mode === "new") return true;
  return (st.type === "extrude" || st.type === "revolve" || st.type === "loft" || st.type === "sweep" || st.type === "solid" || st.type === "import" || st.type === "importMesh") && !scene.steps.slice(0, at).some((x) => !isSuppressed(x) && x.type !== "delete");
}

/**
 * Why the step `id` cannot be repeated as a feature, or null when it can. `before`: where the repeat stands in the list (the feature must come before it).
 * Refused, each in its own words: a step that is gone or suppressed, one that made the body itself, any kind of step but an extrusion, a gear's own extrusion, a slanted one, and one that does not say yet
 * whether it adds or cuts.
 */
export function whyNotFeature(scene: Scene, id: string, before: number = scene.steps.length): string | null {
  const at = scene.steps.findIndex((x) => x.id === id);
  const st = scene.steps[at];
  if (!st) return "the feature this repeats is gone: its step was deleted";
  if (at >= before) return "the feature this repeats comes after the repeat in the History list: drag the repeat below it";
  if (isSuppressed(st)) return "the feature this repeats is suppressed: unsuppress it and its copies are made again";
  if (st.type !== "extrude") return `${KIND_WORDS[st.type] ?? "a step of that kind"} cannot be repeated on its own yet: ${FEATURE_CAN}`;
  if (madeItsBody(scene, id)) return "that extrusion made the body itself: repeat the whole body";
  if (st.params.gear !== undefined) return `a gear's own step cannot be repeated on its own: ${FEATURE_CAN}`;
  if (st.params.slantx !== undefined || st.params.slanty !== undefined) return `a slanted extrusion cannot be repeated on its own yet: ${FEATURE_CAN}`;
  if (st.params.mode !== "add" && st.params.mode !== "cut") return "that extrusion does not say yet whether it adds to the body or cuts it: wait for the model to be made, then repeat it";
  return null;
}

/** Where a copy of the feature goes: a point `p` goes to `turn * p + shift`. `flip`: the map is a reflection (a mirror), so the copy's tool is made on the other side of its plane. */
export interface Place { turn: Mat3; shift: Vec3; flip: boolean }
const mul = (m: Mat3, v: Vec3): Vec3 => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
const IDENT: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
export const placePoint = (pl: Place, p: Vec3): Vec3 => { const q = mul(pl.turn, p); return [q[0] + pl.shift[0], q[1] + pl.shift[1], q[2] + pl.shift[2]]; };
export const placeDir = (pl: Place, d: Vec3): Vec3 => mul(pl.turn, d);
/** A turn about the axis `dir` through `pivot`, then a move: the place of a copy. */
const turned = (turn: Mat3, pivot: Vec3, move: Vec3 = [0, 0, 0]): Place => { const q = mul(turn, pivot); return { turn, shift: [pivot[0] - q[0] + move[0], pivot[1] - q[1] + move[1], pivot[2] - q[2] + move[2]], flip: false }; };
const unit = (v: Vec3): Vec3 | null => { const l = Math.hypot(v[0], v[1], v[2]); return l > 1e-12 ? [v[0] / l, v[1] / l, v[2] / l] : null; };

/** A place of a body repeated along a path (`operation/pathmaps.ts`, `bodyPlaces`): a turn about a point first, if there is one, then a move. */
export function placeOfPath(q: { move: readonly number[]; turn?: { angle: number; pivot: readonly number[]; dir: readonly number[] } | null }): Place {
  const move: Vec3 = [q.move[0] ?? 0, q.move[1] ?? 0, q.move[2] ?? 0];
  const dir = q.turn ? unit([q.turn.dir[0] ?? 0, q.turn.dir[1] ?? 0, q.turn.dir[2] ?? 0]) : null;
  if (!q.turn || !dir) return { turn: IDENT, shift: move, flip: false };
  return turned(aboutDir(dir, q.turn.angle), [q.turn.pivot[0] ?? 0, q.turn.pivot[1] ?? 0, q.turn.pivot[2] ?? 0], move);
}

/**
 * The places of the copies of a linear, circular or mirror repeat step, from its numbers: the very places the kernel puts the copies of a body at (`pattern` in `kernel/occt/interpreter.mjs`), so switching
 * a repeat between the feature and the whole body leaves the copies where they were. The original is not in the list. A path repeat's places come from its path (`placeOfPath`).
 */
export function placesOf(p: Step["params"]): Place[] {
  const num = (k: string): number => Number(p[k] ?? 0);
  if (p.mode === "mirror") {
    const n = unit([num("nx"), num("ny"), num("nz")]);
    if (!n) return [];
    const d = 2 * (num("px") * n[0] + num("py") * n[1] + num("pz") * n[2]);
    return [{ turn: [1 - 2 * n[0] * n[0], -2 * n[0] * n[1], -2 * n[0] * n[2], -2 * n[1] * n[0], 1 - 2 * n[1] * n[1], -2 * n[1] * n[2], -2 * n[2] * n[0], -2 * n[2] * n[1], 1 - 2 * n[2] * n[2]], shift: [d * n[0], d * n[1], d * n[2]], flip: true }];
  }
  const frame = p.f0x !== undefined ? ["f0x", "f0y", "f0z", "f1x", "f1y", "f1z", "f2x", "f2y", "f2z"].map(num) : []; // (the mover was turned: the copies run along its axes, `in_440`)
  const six = p.mode === "circular" ? ["count", "angle", "axis", "px", "py", "pz"].map(num) : ["nx", "dx", "ny", "dy", "nz", "dz"].map(num);
  const list = placements(p.mode === "circular" ? "circular" : "linear", [...six, ...frame]); // (`placements` reads the mover's axes after the six numbers)
  return list.map((c) => (c.turn ? turned(c.turn.dir ? aboutDir(unit(c.turn.dir) ?? [0, 0, 1], c.turn.angle) : about(c.turn.axis, c.turn.angle), c.turn.pivot) : { turn: IDENT, shift: c.move, flip: false }));
}

/** The number of each copy's place in a grid, in the order `placesOf` lists them: i + 1000 j + 1000000 k (no count passes 200), the number the kernel names a repeated body's faces by too. */
export function gridPlaces(p: Step["params"]): number[] {
  const [nx, ny, nz] = ["nx", "ny", "nz"].map((k) => Math.max(1, Math.round(Number(p[k] ?? 0))));
  const out: number[] = [];
  for (let i = 0; i < nx!; i++) for (let j = 0; j < ny!; j++) for (let k = 0; k < nz!; k++) if (i || j || k) out.push(i + 1000 * j + 1000000 * k);
  return out;
}

/**
 * Does a linear or circular repeat step ask for more copies than a repeat makes (the original counted, as the kernel counts a body's)? `placements` answers too many with none, which reads as "one of it":
 * the compiler asks this first, so a repeat of a feature says "that is more than 200 copies" as a repeat of a body does.
 */
export function tooManyCopies(p: Step["params"]): boolean {
  const n = (k: string): number => { const v = Math.round(Number(p[k] ?? 0)); return Number.isFinite(v) ? Math.max(1, v) : Infinity; };
  if (p.mode === "mirror" || p.mode === "path") return false;
  return (p.mode === "circular" ? n("count") : n("nx") * n("ny") * n("nz")) > MOST;
}

/** A rigid motion (no scale) first, then a place. */
export const afterMotion = (m: Rigid, pl: Place): Place => ({ turn: then(m.turn, pl.turn), shift: placePoint(pl, m.shift), flip: pl.flip });

/**
 * What the steps between the feature (at `from`) and its repeat (at `to`) did to the body the feature is on: the moves and turns of the whole model, and of the body named `body` (the body whose face the
 * feature was drawn on, when it was drawn on one). The feature's tool is carried by it before it is placed again, so the copies stand by the feature where it is when the repeat is made.
 * A sentence in place of the motion when that cannot be told: a scale in between (the feature would have to be sized again), a turn or a scale about a point that was not recorded, or a move of one body
 * of several when the feature does not say which body it is on.
 */
export function motionBetween(steps: readonly Step[], from: number, to: number, body: string | null): Rigid | string {
  let m = NONE;
  for (let i = from + 1; i < to; i++) {
    const st = steps[i]!;
    if (isSuppressed(st) || (st.type !== "move" && st.type !== "rotate" && st.type !== "scale")) continue;
    if (st.parts.length && !st.parts.every((r) => r.startsWith("b/"))) continue; // (a move of what is drawn, not of a body)
    if (st.params.body) {
      if (body === null) return "a body was moved after the feature was made, and the feature does not say which body it is on: repeat the feature before the move, or repeat the whole body";
      if (String(st.params.body) !== body) continue;
    } else if (body !== null && leftAlone(steps, st, body)) continue; // (a step of the whole model leaves a body made later than itself as it is, `in_3017`, `leftAlone`)
    if (st.type === "scale") return "the body was scaled after the feature was made: a feature cannot be repeated across a scale yet (repeat it before the scale, or repeat the whole body)";
    const s = motionOf(st);
    if (!s) return "the body was turned after the feature was made, about a point that was not recorded: repeat the feature before the turn, or repeat the whole body";
    m = compose(m, s);
  }
  return m;
}

/** The words of the choice the bar and the path repeat's dialog show (`in_2704`: offer, never silently choose). */
export const FEATURE_WORDS = {
  group: "Repeat",
  feature: "This feature",
  body: "The whole body",
  featureTitle: (name: string): string => `Repeat only the feature ${name}: its extrusion is made again at each place, on the body it is on. A cut that is kept through stays through at every place`,
  bodyTitle: "Repeat the whole body, with everything on it, as Repeat always did",
  field: "What is repeated",
} as const;
