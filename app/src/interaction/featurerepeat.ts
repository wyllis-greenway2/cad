// Repeat aimed at one feature (`dec_feature_feature_repeat`, `in_2703`, `in_2704` F8): what the selection, or the row chosen in the History list, says is to be repeated, and the choice between "this feature"
// and "the whole body" that the bar shows while the repeat is open. No new tool: the Repeat tools that exist (line, round, mirror, along a path) are told which of the two they repeat (`Op.feat`), and the
// step they make says so (`operation/featurerepeat.ts`). A face finds its feature the way it finds its History row (`facestep.ts`, `dec_feature_face_to_step`).
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { normalize } from "../math/vec.ts";
import type { Scene, Step } from "../operation/scene.ts";
import { figureRefs, figureDepths } from "../operation/scene.ts";
import type { Part } from "../operation/part.ts";
import { normalOfPlane } from "../operation/part.ts";
import { whyNotFeature, madeItsBody, featureOf, FEATURE_CAN, FEATURE_WORDS } from "../operation/featurerepeat.ts";
import { BODY_OBJECT } from "./engine.ts";
import { objectOf } from "./objects.ts";
import { stepOfPart } from "./facestep.ts";
import { stepLabel } from "./panels.ts";
import { mirrorStart } from "./mirror.ts";
import type { Op } from "./operations.ts";

export type Box = { lo: Vec3; hi: Vec3 };
/** Who asks for a repeat that may be of a feature: the Repeat tools begun by hand. `row`: the step chosen in the History list, if one is. */
export interface FeatureAsk { row: string | null }
/**
 * What a repeat begun on this selection repeats:
 * - `feature`: one feature (its step), on the body it is on, with the room it takes (for where the arrows start);
 * - `body`: the whole body, with a sentence to say why it is not the feature of the face that was selected;
 * - `refused`: nothing, with why (a row of the History list that cannot be repeated on its own, and nothing else selected);
 * - null: the selection is not about a feature at all (a body, what is drawn, a face of the extrusion that made the body), and Repeat does what it always did.
 */
export type FeatureFound = { kind: "feature"; step: string; body: Ref; box: Box | null } | { kind: "body"; note: string } | { kind: "refused"; why: string } | null;

/** A step's name as the History list has it. */
export const featureName = (scene: Scene, id: string): string => { const st = scene.steps.find((x) => x.id === id); return scene.names?.[id] ?? (st ? stepLabel(st) : "that step"); };

/** The room a feature takes: its figures on their plane, pushed out as far as its depth (both ways when it goes both ways). Null when its sketch is gone. */
export function featureBox(scene: Scene, st: Step): Box | null {
  const pts: Vec3[] = [];
  let plane: Part | undefined;
  for (const r of figureRefs(st)) {
    const p = scene.parts[r];
    if (!p) continue;
    if (!plane && p.plane) plane = scene.parts[p.plane];
    const ends = p.kind === "line" ? [scene.parts[p.a], scene.parts[p.b]] : p.kind === "corner" ? [p] : [];
    for (const c of ends) if (c?.kind === "corner") pts.push(c.at);
    if (p.kind === "line" && p.mid) pts.push(p.mid);
    if (p.kind === "circle") { // (a circle: as far as its radius goes along its plane's two directions; along the world's axes when its plane is gone)
      const c = scene.parts[p.center], pl = p.plane ? scene.parts[p.plane] : undefined;
      const dirs: Vec3[] = pl?.kind === "plane" ? [normalize(pl.u), normalize(pl.v)] : [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
      if (c?.kind === "corner") for (const d of dirs) for (const s of [-1, 1]) pts.push([c.at[0] + s * p.radius * d[0], c.at[1] + s * p.radius * d[1], c.at[2] + s * p.radius * d[2]]);
    }
  }
  if (!pts.length) return null;
  const n = plane?.kind === "plane" ? normalOfPlane(plane) : null;
  const depth = Math.max(...figureDepths(st).map((d) => Math.abs(d)), 0), sign = Math.sign(figureDepths(st)[0] ?? 1) || 1;
  const ways = n ? (Number(st.params.both ?? 0) === 1 ? [depth, -depth] : [sign * depth]) : [];
  const all = [...pts, ...ways.flatMap((d) => pts.map((q): Vec3 => [q[0] + n![0] * d, q[1] + n![1] * d, q[2] + n![2] * d]))];
  return { lo: [0, 1, 2].map((i) => Math.min(...all.map((q) => q[i]!))) as unknown as Vec3, hi: [0, 1, 2].map((i) => Math.max(...all.map((q) => q[i]!))) as unknown as Vec3 };
}

/** The body a feature is on, when it is not told by a face of it: the body whose face it was drawn on, the body it cut, or the only body there is. Null when it cannot be told. */
function bodyOfFeature(scene: Scene, st: Step): Ref | null {
  const bodies = Object.values(scene.parts).filter((p): p is Extract<Part, { kind: "body" }> => p.kind === "body");
  if (bodies.length === 1) return bodies[0]!.ref;
  const plane = figureRefs(st).map((r) => scene.parts[r]?.plane).map((r) => (r ? scene.parts[r] : undefined)).find((p) => p?.kind === "plane");
  const named = plane?.kind === "plane" && plane.onBody === true && plane.body ? String(plane.body) : scene.cutOf?.[st.id]?.length === 1 ? scene.cutOf[st.id]![0]! : null;
  return named ? bodies.find((b) => b.id === named)?.ref ?? null : null;
}

/**
 * What the selection (or, with nothing selected, the row chosen in the History list) says a repeat is of. A face or an edge finds the step that made that very face (`stepOfPart`, `by` "part"); several
 * faces must all be of the one step. A face whose step cannot be repeated on its own still repeats the body, as it did, and says so; a face of the extrusion that made the body is the body.
 */
export function featureAsked(scene: Scene, parts: readonly Part[], ask: FeatureAsk): FeatureFound {
  if (parts.some((p) => p.kind === "body" || p.origin !== "body")) return null; // (the body itself, or something drawn: not a feature)
  const faces = parts.filter((p) => p.kind === "plane" || p.kind === "line");
  if (parts.length && faces.length !== parts.length) return null; // (a corner among them: the body, as before)
  let step: string | null = null;
  if (faces.length) {
    const made = faces.map((f) => stepOfPart(scene, f.ref));
    if (made.some((m) => !m || m.by !== "part")) return null; // (a face that only finds the step of its body)
    const ids = new Set(made.map((m) => m!.step));
    if (ids.size !== 1) return { kind: "body", note: "The faces selected were made by more than one step: the whole body is being repeated. Select faces of one feature to repeat only that" };
    step = [...ids][0]!;
  } else step = ask.row;
  if (step === null) return null;
  const st = scene.steps.find((x) => x.id === step);
  if (!st) return null;
  const fromRow = !faces.length;
  if (madeItsBody(scene, step)) return fromRow ? { kind: "refused", why: `${featureName(scene, step)} made the body itself: select the body to repeat it` } : null;
  const why = whyNotFeature(scene, step);
  if (why) return fromRow ? { kind: "refused", why: `${featureName(scene, step)}: ${why}` } : { kind: "body", note: `This face was made by ${featureName(scene, step)}, and ${why}. The whole body is being repeated` };
  const body = faces.length ? objectOf(scene, faces[0]!.ref) : bodyOfFeature(scene, st);
  if (!body || scene.parts[body]?.kind !== "body") return fromRow ? { kind: "refused", why: `select a face of ${featureName(scene, step)} to repeat it: there are several bodies and its row does not say which one it is on` } : null;
  return { kind: "feature", step, body, box: featureBox(scene, st) };
}

/** The sentence for a round face (the wall of a hole, the side of a pin) that no extrusion owns up to, when a repeat is begun on it by hand. */
export const roundNotFeature = (outside: boolean): string => (outside
  ? `this round side was not made by an extrusion onto the body, so it cannot be repeated on its own yet (${FEATURE_CAN}): double-click the body to repeat all of it`
  : `this hole was not made by an extrusion that cuts, so it cannot be repeated on its own yet (${FEATURE_CAN}): a row of holes is made with the Fastener tool (select the face, then Fastener tool, and set the rows), or by repeating the circle in the sketch`);

/** What is said when a repeat begins: which of the two is being repeated and where the other is, or why the whole body is (never chosen without a word, `in_2704`). Null for a repeat that has no feature to offer. */
export function featureSaid(scene: Scene, op: Op): string | null {
  if (op.featNote) return op.featNote;
  if (!op.feat) return null;
  return op.feat.on
    ? `Repeating the feature ${featureName(scene, op.feat.step)} on its body. "${FEATURE_WORDS.body}" on the bar repeats the body instead`
    : `Repeating the whole body. "${FEATURE_WORDS.feature}" on the bar repeats only ${featureName(scene, op.feat.step)}`;
}

const boxOfBody = (scene: Scene, body: Ref | undefined): Box | null => {
  const one = body ? scene.parts[body] : undefined;
  if (one?.kind === "body" && one.bbox) return { lo: one.bbox.min, hi: one.bbox.max };
  const pts = Object.values(scene.parts).filter((p) => p.kind === "corner" && p.origin === "body").map((p) => (p as { at: Vec3 }).at);
  return pts.length ? { lo: [0, 1, 2].map((i) => Math.min(...pts.map((q) => q[i]!))) as unknown as Vec3, hi: [0, 1, 2].map((i) => Math.max(...pts.map((q) => q[i]!))) as unknown as Vec3 } : null;
};

/**
 * A mirror as it begins for a feature or for the whole body. Of a feature: the arrows stand in the feature and the plane begins through the middle of the body, where a second hole or boss on the other
 * side usually goes. Of the body: the plane begins at the body's side, as a mirror always did (`mirrorStart`).
 */
export function mirrorFor(scene: Scene, op: Op, on: boolean): Op {
  if (op.kind !== "mirror" || !op.feat) return op;
  const body = boxOfBody(scene, op.parts[0]);
  if (!body) return { ...op, feat: { ...op.feat, on } };
  const axis = op.mirrorAxis ?? 0;
  const { frame: _f, ...open } = op;
  const rest = { ...open, pivot: null }; // (the mover goes back to where a mirror begins: in the middle of what is mirrored, along the world's axes)
  if (!on || !op.feat.box) return { ...rest, feat: { ...op.feat, on }, mirrorBox: body, mirrorAt: mirrorStart(body, null, axis).at };
  return { ...rest, feat: { ...op.feat, on }, mirrorBox: op.feat.box, mirrorAt: [0, 1, 2].map((i) => (body.lo[i]! + body.hi[i]!) / 2) as unknown as Vec3 };
}

/** The open repeat or mirror switched between this feature and the whole body: the numbers stay; a mirror's plane begins again where it begins for that choice. */
export function repeatWhat(scene: Scene, op: Op, on: boolean): Op {
  if (!op.feat || op.feat.on === on) return op;
  return op.kind === "mirror" && !op.stepOpen ? mirrorFor(scene, op, on) : { ...op, feat: { ...op.feat, on } }; // (a mirror step opened again keeps the plane it has)
}

/** The repeat step's word for what it repeats, as the open repeat has it: the feature, none for a new repeat of the body, and an empty word to take the feature out of a step that is being changed. */
export const featureParam = (op: Op, editing: boolean): Record<string, string> => (!op.feat ? {} : op.feat.on ? { feature: op.feat.step } : editing ? { feature: "" } : {});

/** The feature of a repeat step opened again, as the open repeat's choice (on: the step repeats it). Null for a repeat of the body. */
export function featOfStep(scene: Scene, st: Step): NonNullable<Op["feat"]> | null {
  const id = featureOf(st);
  const src = id ? scene.steps.find((x) => x.id === id) : undefined;
  return id && src ? { step: id, on: true, box: featureBox(scene, src) } : null;
}
