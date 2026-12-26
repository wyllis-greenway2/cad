// The body's frame (`in_204`): the moves and turns of the whole body are steps after the extrude that made it; the sketch that made it is carried along with each of them (so it stays attached to the body),
// and the extrude reads the sketch back through the motions that came after it, since the step list moves the body again by itself. Pure: numbers in, numbers out.
import type { Vec3 } from "../math/vec.ts";
import { about, aboutDir, then, transpose } from "../math/rotation.ts";
import type { Mat3 } from "../math/rotation.ts";
import type { Step } from "./scene.ts";

/** A motion that keeps shapes (a move, a turn, and a scale that is the same all ways): a point goes to `k * turn * point + shift`. */
export interface Rigid { turn: Mat3; shift: Vec3; /** the scale, 1 for a move or a turn */ k: number }
export const NONE: Rigid = { turn: [1, 0, 0, 0, 1, 0, 0, 0, 1], shift: [0, 0, 0], k: 1 };

const mul = (m: Mat3, v: Vec3): Vec3 => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
export const applyPoint = (r: Rigid, p: Vec3): Vec3 => { const q = mul(r.turn, p); return [r.k * q[0] + r.shift[0], r.k * q[1] + r.shift[1], r.k * q[2] + r.shift[2]]; };
export const applyDir = (r: Rigid, d: Vec3): Vec3 => mul(r.turn, d);
/** a, then b. */
export const compose = (a: Rigid, b: Rigid): Rigid => ({ turn: then(a.turn, b.turn), shift: applyPoint(b, a.shift), k: a.k * b.k });
export const inverse = (r: Rigid): Rigid => { const t = transpose(r.turn); const s = mul(t, r.shift); return { turn: t, shift: [-s[0] / r.k, -s[1] / r.k, -s[2] / r.k], k: 1 / r.k }; };

/** A turn of `deg` degrees about the axis through `point` with direction `dir` (the right hand rule), or a slide of `mm` along `dir`: the motion of a joint, as a rigid motion. */
export function jointOf(kind: "turn" | "slide", point: Vec3, dir: Vec3, amount: number): Rigid {
  const l = Math.hypot(dir[0], dir[1], dir[2]) || 1;
  const d: Vec3 = [dir[0] / l, dir[1] / l, dir[2] / l];
  if (kind === "slide") return { turn: [1, 0, 0, 0, 1, 0, 0, 0, 1], shift: [d[0] * amount, d[1] * amount, d[2] * amount], k: 1 };
  const a = (amount * Math.PI) / 180, [c, s] = [Math.cos(amount * Math.PI / 180), Math.sin(a)], t = 1 - c;
  const turn: Mat3 = [t * d[0] * d[0] + c, t * d[0] * d[1] - s * d[2], t * d[0] * d[2] + s * d[1], t * d[0] * d[1] + s * d[2], t * d[1] * d[1] + c, t * d[1] * d[2] - s * d[0], t * d[0] * d[2] - s * d[1], t * d[1] * d[2] + s * d[0], t * d[2] * d[2] + c];
  const q = mul(turn, point);
  return { turn, shift: [point[0] - q[0], point[1] - q[1], point[2] - q[2]], k: 1 };
}
/** The motion one step of the whole body makes, when the sketches were carried along with it (`follow`), else null (older steps, and anything that is not a move or a turn). */
function stepMotion(st: Step): Rigid | null {
  return Number(st.params.follow) === 1 ? motionOf(st) : null;
}

/** The motion a move, turn or scale step of the whole body makes, whatever else it does (null if it is none of those, or a turn / scale about a point that was not recorded). */
export function motionOf(st: Step): Rigid | null {
  if (st.type !== "move" && st.type !== "rotate" && st.type !== "scale") return null;
  const axis = Number(st.params.axis ?? 0) as 0 | 1 | 2;
  const v = Number(st.params.value ?? 0);
  if (st.type === "move") { const d: [number, number, number] = st.params.vx !== undefined ? [Number(st.params.vx), Number(st.params.vy), Number(st.params.vz)] : [0, 0, 0]; if (st.params.vx === undefined) d[axis] = v; return { turn: NONE.turn, shift: d, k: 1 }; }
  if (st.params.px === undefined) return null; // (a turn or a scale about the middle of the body, which was not recorded)
  const pivot: Vec3 = [Number(st.params.px), Number(st.params.py), Number(st.params.pz)];
  if (st.type === "scale") return { turn: NONE.turn, shift: [pivot[0] * (1 - v), pivot[1] * (1 - v), pivot[2] * (1 - v)], k: v };
  const turn = st.params.dx !== undefined ? aboutDir([Number(st.params.dx), Number(st.params.dy), Number(st.params.dz)], v) : about(axis, v);
  const moved = mul(turn, pivot);
  return { turn, shift: [pivot[0] - moved[0], pivot[1] - moved[1], pivot[2] - moved[2]], k: 1 };
}

// A step of the whole model belongs to the bodies that were there when it was made (`in_3017`; row 11 of the modelling session of `in_2991`, position items 10 and 20). A move, turn, scale, mirror or
// repeat made of the whole model names no body. With History rolled back to above it, a body drawn there stands before the step in the list, and the step, made again, took it too: the new body was
// turned or copied with the first, and a turn about the middle of the model was about the middle of both. When a step was made is in its own id (the number counts up as parts and steps are made, and a
// row dragged elsewhere keeps it), and a body is named after the step that made it, so nothing more is written on the step: a step that names no body leaves alone each body that a step with a later
// number than its own added before it in the list. A file saved before this means the same, read this way. One rule for the kernel (`addedLater`, the `except` of a transform or a pattern op in
// `compiler/graph.ts`) and for what the page works out itself (`leftAlone`: a sketch on a face of such a body is not carried by the step, `laterMotion`).
/** When a step was made: the number in its id (`s_017`, `s_017z0`: 17). Null for an id of another form, which says nothing of it. */
export const madeAt = (id: string): number | null => { const m = /^s_(\d+)/.exec(id); return m ? Number(m[1]) : null; };
/** The kinds of step that can add a body to the model: a figure made into a piece (unless it says it cuts: the piece a cut splits off is part of the body it was cut from), a file read in, a repeat's copies. */
const ADDS_BODIES = new Set(["extrude", "revolve", "loft", "sweep", "solid", "import", "importMesh", "pattern", "split"]);
const addsBodies = (st: Step): boolean => ADDS_BODIES.has(st.type) && st.params.mode !== "cut";
/** The steps before `st` in the list whose bodies `st`, a step of the whole model, leaves as they are: the ones that can add a body and were made later than `st`. None for a step that names its body. */
export function addedLater(steps: readonly Step[], st: Step): Step[] {
  const at = madeAt(st.id), i = steps.findIndex((x) => x.id === st.id);
  if (st.params.body || at === null || i < 0) return [];
  const taken = takenOf(st);
  return steps.slice(0, i).filter((x) => addsBodies(x) && (madeAt(x.id) ?? -Infinity) > at && !taken.has(x.id));
}
/**
 * The steps a step of the whole model takes the bodies of although they were made later than it (`takes`: their ids, with a space between): the ones the person put before it by dragging a row of the
 * History list, the step's own or the body's. A drag is the person saying where the step stands ("the later steps are made again", `dec_feature_history_rows`), which a body drawn with History rolled
 * back is not; the number in an id cannot tell the two apart, so the drag writes it (`takenByDrag`; review of `in_3017`: a Move dragged below a second body was accepted and then left that body where it
 * was, with no word).
 */
const takenOf = (st: Step): Set<string> => new Set(String(st.params.takes ?? "").split(" ").filter(Boolean));
/** The kinds of step that work on the whole model when they name no body: a move, a turn, a scale, and a mirror or repeat (`compiler/graph.ts`: the `except` of a transform or a pattern op). */
const OF_WHOLE_MODEL = new Set(["move", "rotate", "scale", "pattern"]);
/**
 * What a drag of rows writes on the steps of the whole model (`takes`): for each such step, the body-adding steps made later than it that stand before it in the list after the drag and did not before.
 * `before` and `after` are the list as it was and as the drag leaves it. The steps to change, each with its new `takes`; none when the drag put no later-made body before a whole-model step.
 */
export function takenByDrag(before: readonly Step[], after: readonly Step[]): { id: string; takes: string }[] {
  const out: { id: string; takes: string }[] = [];
  for (const st of after) {
    if (!OF_WHOLE_MODEL.has(st.type)) continue;
    const ahead = new Set(before.slice(0, before.findIndex((x) => x.id === st.id)).map((x) => x.id)); // (what stood before it already is as it was: a body drawn with History rolled back stays left alone)
    const crossed = addedLater(after, st).filter((x) => !ahead.has(x.id));
    if (crossed.length) out.push({ id: st.id, takes: [...takenOf(st), ...crossed.map((x) => x.id)].join(" ") });
  }
  return out;
}
/** Whether a step of the whole model leaves the body of that name as it is (a body is named after the step that made it: `x_<step>`, `x_<step>.<n>`). */
export const leftAlone = (steps: readonly Step[], st: Step, body: string): boolean => { if (!st.params.body && String(st.params.spare ?? "").split(" ").includes(body)) return true; const maker = body.replace(/^x_/, "").split(".")[0]; return addedLater(steps, st).some((x) => x.id === maker); };

/** What the later steps of the whole body do to something made at step `index`: all their motions, one after another. */
export function laterMotion(steps: readonly Step[], index: number, belongs: (body: string) => boolean = () => false, /** a move of the body the step itself made counts (false: only those `belongs` says, for a sketch that is tied to a face of another body) */ own = true, /** the body the thing is on, when it is known: a step of the whole model that leaves that body as it is (`leftAlone`) does not count */ of?: string): Rigid {
  let m = NONE;
  for (let i = index + 1; i < steps.length; i++) {
    const st = steps[i]!;
    if (of !== undefined && !st.params.body && leftAlone(steps, st, of)) continue;
    // a move of one body of several carries only the sketches of the step that made that body (`in_271`)
    if (st.params.body && !(own && st.params.body === `x_${steps[index]?.id}`) && !belongs(String(st.params.body))) continue;
    const s = stepMotion(st);
    if (s) m = compose(m, s);
  }
  return m;
}

/** A motion as a 4 x 4 matrix, column by column (what a graphics card takes): a point goes to `k * turn * point + shift`. */
export function matrixOf(r: Rigid): number[] {
  const t = r.turn;
  return [r.k * t[0], r.k * t[3], r.k * t[6], 0, r.k * t[1], r.k * t[4], r.k * t[7], 0, r.k * t[2], r.k * t[5], r.k * t[8], 0, r.shift[0], r.shift[1], r.shift[2], 1];
}
