// A copy of a body that stands alone (`in_2685`, `q_copies_linked_or_independent`): the exact shape of the body as it is now is read from the kernel as BREP text and kept in a step of its own, like an imported body, so
// nothing the original does later (a change of its steps, its deletion) reaches the copy, and every hole and round it has is in it. It has no steps behind it: it is pushed, pulled, cut, filleted, moved and mated like any body.
import { featureOf } from "../operation/featurerepeat.ts";
import type { Kernel } from "./engine.ts";
import type { Session } from "./session.ts";
import { run, undoUser, scene as sceneOf } from "./session.ts";
import { exportFile } from "./exportfile.ts";
import { nextId } from "../operation/scene.ts";
import { pack } from "./enginefiles.ts";
import type { Ref } from "../shared/ref.ts";
import { placements } from "../operation/repeat.ts";
import type { Placement } from "../operation/repeat.ts";
import type { Vec3 } from "../math/vec.ts";
import { bodyOfPart } from "../operation/roundbody.ts";

const MAX_BYTES = 100e6;
/** `fresh` is the new bodies as far as the scene has them: in the page a body is in the scene only once the kernel's thread has answered, so it is empty there. `expected` is the body the step will make, by the name it will have, and
 * `count` how many copies were asked for, both known at once (`in_2689`, `multi-paste-works-once`, `multi-make-independent-flow`). */
export type FrozenOutcome = { ok: true; session: Session; fresh: Ref[]; expected: Ref[]; count: number } | { ok: false; error: string };

/** Copies of the bodies `ids` that stand alone, one for each place (`in_2685`): one step that holds the shape once and the places. */
export async function frozenRepeat(s: Session, kernel: Kernel, ids: string[], places: Placement[], name: string, onto?: { session: Session; drop: string }): Promise<FrozenOutcome> {
  const made = await exportFile(s, kernel, "brep", ids, "copy.brep");
  if (!made.ok) return { ok: false, error: made.error };
  const text = new TextDecoder().decode(made.bytes);
  if (text.length > MAX_BYTES / Math.max(1, places.length) && text.length > 5e6) return { ok: false, error: "this body is too large to repeat as bodies of their own" };
  const scene = sceneOf(s);
  const before = new Set(Object.keys(scene.parts));
  const list = places.map((q) => ({ move: q.move, ...(q.turn ? { turn: { angle: q.turn.angle, pivot: q.turn.pivot, dir: q.turn.dir ?? [0, 1, 2].map((k) => (k === q.turn!.axis ? 1 : 0)) } } : {}) }));
  const params = { data: pack(text), name, format: "brep", places: JSON.stringify(list) };
  if (onto) { // (a repeat made independent: its step is taken out and the copies put in as one change of the model as it stands, so one undo gives the linked repeat back; the history was cut back to before the repeat instead, and undo left only the original, `in_2689`, `multi-make-independent-flow`)
    const id = nextId(sceneOf(onto.session), "s");
    const swapped = run(onto.session, { type: "batch", commands: [{ type: "removeStep", id: onto.drop }, { type: "addStep", step: { id, type: "import", parts: [], params } }] });
    if (sceneOf(swapped).steps.some((st) => st.id === id)) return { ok: true, session: swapped, fresh: [], expected: [], count: places.length };
  }
  const done = run(s, { type: "addStep", step: { id: nextId(scene, "s"), type: "import", parts: [], params } });
  if (sceneOf(done).steps.length === scene.steps.length) return { ok: false, error: done.message ?? "the copies could not be made" };
  const fresh = Object.values(sceneOf(done).parts).filter((p) => p.kind === "body" && !before.has(p.ref)).map((p) => p.ref);
  return { ok: true, session: done, fresh, expected: [], count: fresh.length || places.length };
}

/** A copy of the bodies `ids` (as the model stands now) moved by `shift`, as a step of its own. */
export async function frozenCopy(s: Session, kernel: Kernel, ids: string[], shift: Vec3, name: string): Promise<FrozenOutcome> {
  const made = await exportFile(s, kernel, "brep", ids, "copy.brep");
  if (!made.ok) return { ok: false, error: made.error };
  const text = new TextDecoder().decode(made.bytes);
  if (text.length > MAX_BYTES) return { ok: false, error: "this body is too large to copy as a body of its own" };
  const scene = sceneOf(s);
  const before = new Set(Object.keys(scene.parts));
  const params: Record<string, string | number> = { data: pack(text), name, format: "brep" };
  if (shift[0] !== 0) params.sx = shift[0];
  if (shift[1] !== 0) params.sy = shift[1];
  if (shift[2] !== 0) params.sz = shift[2];
  const id = nextId(scene, "s");
  const done = run(s, { type: "addStep", step: { id, type: "import", parts: [], params } });
  if (sceneOf(done).steps.length === scene.steps.length) return { ok: false, error: done.message ?? "the copy could not be made" };
  const fresh = Object.values(sceneOf(done).parts).filter((p) => p.kind === "body" && !before.has(p.ref)).map((p) => p.ref);
  // (one name for each body copied, as the kernel names the bodies of one step, `x_<id>`, `x_<id>.1`, ... (`bodies.mjs`): with two bodies copied only the first was selected and kept as what is copied, so the next
  // paste pasted one, review of `in_2689`, `multi-paste-works-once`)
  return { ok: true, session: done, fresh, expected: ids.map((_, k) => (k ? `b/x_${id}.${k}/o` : `b/x_${id}/o`) as Ref), count: 1 };
}

const FRAME = ["f0x", "f0y", "f0z", "f1x", "f1y", "f1z", "f2x", "f2y", "f2z"];
/** The repeat of a body that can be made independent: the last step of the history, a linear or circular repeat (a step later than it would be left without the copies it names). */
function lastRepeat(s: Session) {
  const sc = sceneOf(s);
  const st = sc.steps.at(-1);
  return st && st.type === "pattern" && (st.params.mode === "linear" || st.params.mode === "circular") && !featureOf(st) ? st : null; // (a repeat of one feature made no bodies to stand alone, `dec_feature_feature_repeat`)
}
/** Why the repeat of the selected body cannot be made independent, or null. */
export function whyNoIndependent(s: Session, selected: readonly Ref[]): string | null {
  const st = lastRepeat(s);
  if (!st) return "only the last step can be made independent, and only a linear or circular repeat: take the later steps out first, or repeat again as Independent";
  const sc = sceneOf(s);
  // (a face, an edge or a corner of a copy is enough, as its body: one click on a copy takes a face, and the tool kept asking, `in_2689`, `multi-make-independent-flow`)
  const mine = selected.some((r) => { const b = bodyOfPart(sc, r); const id = (b ? (sc.parts[b] as { id?: string } | undefined)?.id : undefined) ?? ""; return id === `x_${st.id}` || id.startsWith(`x_${st.id}.`); });
  return mine ? null : "select a body of the repeat";
}
/** The last repeat made independent: the history goes back to before it, and the copies are made from the body's exact shape at the same places (`in_2686`). */
export async function independentOfLast(s: Session, kernel: Kernel): Promise<FrozenOutcome> {
  const st = lastRepeat(s);
  if (!st) return { ok: false, error: "only the last step can be made independent" };
  const p = st.params;
  const n = (k: string) => Number(p[k] ?? 0);
  const v = [...(p.mode === "linear" ? [n("nx"), n("dx"), n("ny"), n("dy"), n("nz"), n("dz")] : [n("count"), n("angle"), n("axis"), n("px"), n("py"), n("pz")]), ...(p.f0x !== undefined ? FRAME.map(n) : [])];
  const places = placements(p.mode === "linear" ? "linear" : "circular", v);
  if (!places.length) return { ok: false, error: "that repeat makes no copy" };
  const before = undoUser(s);
  const bodies = Object.values(sceneOf(before).parts).filter((q) => q.kind === "body").map((q) => (q as { id?: string }).id).filter((x): x is string => !!x);
  const ids = p.body ? [String(p.body)] : bodies;
  if (!ids.length) return { ok: false, error: "there is no body to copy" };
  return frozenRepeat(before, kernel, ids, places, "Copy", { session: s, drop: st.id });
}
