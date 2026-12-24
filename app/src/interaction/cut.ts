// Cut (`in_294`, `q_boolean_regions`): the bodies selected are shown as the parts they make together (only the first, only the second, where they overlap, ...), each with a plus (kept) or a minus (tossed);
// what is kept is made into the result as one `combine` step, joined into one body where it touches or kept as separate bodies. Add is "keep every part and join".
// Subtract and Intersect ask the same way about whole bodies (`in_2704`, `in_2705`, `dec_boolean_cut`): a plus or a minus on each body the tool would use up, a minus to begin with (used up, as before), a plus
// keeps that body as a body of its own beside the result. It is the same state, the same control and the same click as the parts' (`whole` says which); the step is the plain `combine` with the bodies kept named in `kept`.
import { t } from "../shared/i18n.ts";
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import type { Scene, Step } from "../operation/scene.ts";
import { nextId } from "../operation/scene.ts";
import type { Command } from "../operation/commands.ts";

export interface CutState {
  /** the bodies, in the order they were selected (A is the first) */
  bodies: Ref[];
  /** the parts that are kept: each a number whose bits say which bodies the part is in (1: only A; 3: A and B; 2: only B) */
  keep: number[];
  /** the kept parts that touch become one body (else they stay as they are) */
  join: boolean;
  /**
   * Subtract or Intersect (`in_2705`): the controls stand on whole bodies, not on the parts they make. `keep` then holds the bodies kept, each by its own bit (1: A, 2: B, 4: C).
   * `targets`: Subtract's bodies to cut, the first so many of `bodies` (they are not asked about: they stay). `edit`: the step that is opened again, changed in place. `boxes`: where the bodies stood before
   * that step (a body it used up is not in the model as shown), in the order of `bodies`.
   */
  whole?: { mode: BooleanMode; targets?: number; edit?: string; boxes?: (Box | null)[] };
}
export type BooleanMode = "subtract" | "intersect";

const LETTERS = "ABCDEFGH";
export interface CutPart { mask: number; at: Vec3; label: string; tip: string; kept: boolean; /** the whole of the control's tooltip, when it is not about a part kept or tossed (a whole body of Subtract or Intersect) */ title?: string; /** the control of a body that is cut: a click swaps the two sides */ swap?: boolean }

type Box = { min: readonly number[]; max: readonly number[] };
const bodyBox = (sc: Scene, ref: Ref): Box | null => { const b = sc.parts[ref]; return b?.kind === "body" && b.bbox ? b.bbox : null; };
const centre = (b: Box): Vec3 => [0, 1, 2].map((i) => (b.min[i]! + b.max[i]!) / 2) as unknown as Vec3;
/** Where the control of one body alone stands: its middle, moved away from where the other bodies meet it, so the control is on the part that is only its own. */
function alone(mine: Box, others: Box[]): Vec3 {
  const c = centre(mine);
  if (!others.length) return c;
  const meet = centre({ min: [0, 1, 2].map((a) => Math.min(...others.map((b) => Math.max(b.min[a]!, mine.min[a]!)))), max: [0, 1, 2].map((a) => Math.max(...others.map((b) => Math.min(b.max[a]!, mine.max[a]!)))) });
  const d = [c[0] - meet[0], c[1] - meet[1], c[2] - meet[2]];
  const len = Math.hypot(d[0]!, d[1]!, d[2]!) || 1;
  const half = Math.hypot(mine.max[0]! - mine.min[0]!, mine.max[1]! - mine.min[1]!, mine.max[2]! - mine.min[2]!) / 2;
  return [c[0] + (d[0]! / len) * half * 0.45, c[1] + (d[1]! / len) * half * 0.45, c[2] + (d[2]! / len) * half * 0.45];
}

/** The name a step gives a body (`b/<name>/o`), or "" for what is no such name. */
const nameOf = (r: Ref): string => (r.startsWith("b/") ? r.split("/")[1]! : "");
/** What the tool is called on the screen. */
export const BOOLEAN_LABEL: Record<BooleanMode, string> = { subtract: "Subtract", intersect: "Intersect" };
/** The words of a whole body's control and of its switch in the bar (`dec_standard_terms`: the body is kept or removed, as other CAD programs' "keep tools" says it). */
export const KEEP_WORDS = {
  kept: (tool: string) => `Kept as a body of its own after ${tool} (click to have it removed)`,
  removed: (tool: string) => `Removed by ${tool} (click to keep it as a body of its own)`,
  on: "kept",
  off: "removed",
};
export const SWAP_WORDS = { label: "Swap", title: "This body is cut (click to swap)" };
/** Subtract with its two sides exchanged: the cutters are cut, by what was cut. Plus or minus goes with being a cutter: if any was kept, the new cutters are. */
export function swapSides(cut: CutState): CutState {
  const w = cut.whole;
  if (w?.mode !== "subtract" || cut.bodies.length < 2) return cut;
  const n = w.targets ?? 1, turn = <T>(a: readonly T[]): T[] => [...a.slice(n), ...a.slice(0, n)];
  const targets = cut.bodies.length - n, kept = cut.keep.length > 0;
  return { ...cut, bodies: turn(cut.bodies), keep: kept ? cut.bodies.flatMap((_, i) => (i >= targets ? [1 << i] : [])) : [], whole: { ...w, targets, ...(w.boxes ? { boxes: turn(w.boxes) } : {}) } };
}
/** A body clicked while Subtract is up: taken in (as a cutter; the very first one is the body cut), or taken out again. A plus stays with its body while it cuts. */
export function toggleCutBody(cut: CutState, body: Ref): CutState {
  const w = cut.whole;
  if (w?.mode !== "subtract") return cut;
  const at = cut.bodies.indexOf(body), n = w.targets ?? 1, kept = new Set(cut.bodies.filter((_, i) => cut.keep.includes(1 << i)));
  const bodies = at < 0 ? [...cut.bodies, body] : cut.bodies.filter((r) => r !== body);
  const targets = Math.max(1, Math.min(at >= 0 && at < n ? n - 1 : n, bodies.length - 1));
  return { ...cut, bodies, keep: bodies.flatMap((r, i) => (i >= targets && kept.has(r) ? [1 << i] : [])), whole: { ...w, targets } };
}
/** Which of a Boolean step's bodies the tool would use up, and so asks about: Subtract's cutters (the bodies after those it cuts), every body of an Intersect. */
export const askedBodies = (mode: BooleanMode, count: number, targets = 1): number[] => Array.from({ length: count }, (_, i) => i).filter((i) => mode === "intersect" || i >= Math.max(1, targets));
/**
 * The bodies a `combine` step keeps beside its result, by the names the step gives them (`in_2705`): the ones named in `kept`; a step of an older file says `keep: 1` instead, which keeps every body but the
 * one that stays (Subtract's cutters, all but the first of an Intersect). A body deleted since (`drop`) is not kept.
 */
export function keptBodies(st: Pick<Step, "parts" | "params">): string[] {
  const mode = st.params.mode;
  if (mode !== "subtract" && mode !== "intersect") return [];
  const names = st.parts.map(nameOf);
  const targets = mode === "subtract" ? Math.max(1, Math.min(Number(st.params.targets) || 1, names.length - 1)) : 1;
  const listed = new Set(String(st.params.kept ?? "").split(",").filter(Boolean));
  const dropped = new Set(String(st.params.drop ?? "").split(",").filter(Boolean));
  const old = Number(st.params.keep) === 1;
  return names.filter((n, i) => !!n && !dropped.has(n) && ((old && i >= targets) || (listed.has(n) && askedBodies(mode, names.length, targets).includes(i))));
}

/**
 * The body a Subtract or an Intersect step leaves its result under, by the name the step gives it, as the engine names it (`combine` in `interpreter.mjs`, `stays`): the first body of the step, but for an
 * Intersect that keeps bodies by name (`kept`) the first body that is not kept, since a kept body goes on under its own name (a body kept and deleted since, `drop`, still counts as kept here: a deletion
 * does not rename what is left). Null when every body of an Intersect is kept: the overlap is then a new body, named by the step itself (`x_<step>`).
 */
export function resultBody(st: Pick<Step, "parts" | "params">): string | null {
  const names = st.parts.map(nameOf);
  const listed = Number(st.params.keep) === 1 ? [] : String(st.params.kept ?? "").split(",").filter(Boolean);
  return st.params.mode === "intersect" && listed.length ? names.find((n) => !!n && !listed.includes(n)) ?? null : names[0] || null;
}

/** The parts the bodies make (the ones whose boxes can meet: the kernel says if one is really empty), where to put the control of each, and whether it is kept. */
export function cutParts(sc: Scene, cut: CutState): CutPart[] {
  if (cut.whole) {
    // a whole body each: the control of "only this body" of the parts, on every body the tool would use up (a body with no box, one that is not there any more, has none)
    const w = cut.whole, tool = BOOLEAN_LABEL[w.mode];
    const all = cut.bodies.map((r, i) => w.boxes?.[i] ?? bodyBox(sc, r));
    const asked = askedBodies(w.mode, cut.bodies.length, w.targets);
    // (Subtract has a control on the bodies that are cut too: it swaps the two sides)
    return cut.bodies.flatMap((_, i): CutPart[] => {
      const mine = all[i], swap = !asked.includes(i);
      if (!mine || i > 30) return [];
      const at = alone(mine, all.filter((b, k): b is Box => !!b && k !== i));
      const kept = swap || cut.keep.includes(1 << i);
      return [{ mask: 1 << i, at, label: swap ? "Cut" : "", tip: "", kept, title: swap ? SWAP_WORDS.title : kept ? KEEP_WORDS.kept(tool) : KEEP_WORDS.removed(tool), ...(swap ? { swap: true } : {}) }];
    });
  }
  const boxes = cut.bodies.map((r) => bodyBox(sc, r));
  if (boxes.some((b) => !b) || boxes.length > LETTERS.length) return [];
  const bx = boxes as Box[];
  const out: CutPart[] = [];
  for (let mask = 1; mask < 1 << bx.length; mask++) {
    const inside = bx.filter((_, i) => (mask >> i) & 1);
    const lo = [0, 1, 2].map((a) => Math.max(...inside.map((b) => b.min[a]!)));
    const hi = [0, 1, 2].map((a) => Math.min(...inside.map((b) => b.max[a]!)));
    if (lo.some((v, a) => v >= hi[a]! - 1e-9)) continue; // (boxes that do not meet)
    const names = bx.map((_, i) => LETTERS[i]!).filter((_, i) => (mask >> i) & 1);
    let at: Vec3 = [0, 1, 2].map((a) => (lo[a]! + hi[a]!) / 2) as unknown as Vec3;
    if (inside.length === 1) at = alone(inside[0]!, bx.filter((_, i) => !((mask >> i) & 1)));
    out.push({ mask, at, label: inside.length === 1 ? names[0]! : names.join("∩"), tip: inside.length === 1 ? `only ${names[0]}` : `where ${t("{0} and {1}", names.slice(0, -1).join(", "), names[names.length - 1]!)} meet`, kept: cut.keep.includes(mask) });
  }
  return out;
}

/** The step that makes the kept parts. */
export function cutStep(sc: Scene, cut: CutState): Command | null {
  if (cut.whole) {
    if (cut.bodies.length < 2) return null; // (Subtract with fewer than two clicked: nothing to make yet)
    // Subtract or Intersect: the plain step, with the bodies kept named as the step names them. Opened again, the step itself is changed (and what an older file said with `keep` is said by `kept` from then on).
    const w = cut.whole;
    const kept = askedBodies(w.mode, cut.bodies.length, w.targets).filter((i) => cut.keep.includes(1 << i)).map((i) => nameOf(cut.bodies[i]!)).filter(Boolean).join(",");
    if (w.edit) return { type: "setStepParams", id: w.edit, parts: cut.bodies, params: { kept, keep: 0, ...(w.mode === "subtract" ? { targets: w.targets ?? 1 } : {}) } };
    return { type: "addStep", step: { id: nextId(sc, "s"), type: "combine", parts: cut.bodies, params: { mode: w.mode, ...((w.targets ?? 1) > 1 ? { targets: w.targets! } : {}), ...(kept ? { kept } : {}) } } };
  }
  if (!cut.keep.length) return null;
  return { type: "addStep", step: { id: nextId(sc, "s"), type: "combine", parts: cut.bodies, params: { mode: "regions", regions: [...cut.keep].sort((a, b) => a - b).join(","), join: cut.join ? 1 : 0 } } };
}

/** A cut that starts as a subtract: the first body kept, what the others take away tossed. */
export const startCut = (bodies: Ref[]): CutState => ({ bodies, keep: [1], join: true });

/** Subtract or Intersect asking about whole bodies: none kept to begin with (each control a minus: the body is used up, as the tool always did, `in_2705`). */
export const startBoolean = (mode: BooleanMode, bodies: Ref[], targets = 1, kept: Ref[] = []): CutState => ({ bodies, keep: bodies.flatMap((r, i) => (kept.includes(r) ? [1 << i] : [])), join: true, whole: { mode, ...(targets > 1 ? { targets } : {}) } });
/** A Subtract or Intersect step opened again (`in_2705`): its bodies with what it keeps now, to be changed in place. `before`: the model just before the step, where the bodies it used up still stand. */
export function reopenBooleanStep(before: Scene, st: Step): CutState | null {
  const mode = st.params.mode;
  if (st.type !== "combine" || (mode !== "subtract" && mode !== "intersect")) return null;
  const kept = new Set(keptBodies(st));
  const targets = mode === "subtract" ? Math.max(1, Math.min(Number(st.params.targets) || 1, st.parts.length - 1)) : 1;
  // (a body is named `b/<name>/o` by the step whatever it is called in the model shown: found before the step by that name)
  const boxes = st.parts.map((r) => { const n = nameOf(r); const b = Object.values(before.parts).find((p) => p.kind === "body" && (p.ref === r || p.id === n)); return b?.kind === "body" && b.bbox ? b.bbox : null; });
  return { bodies: st.parts, keep: st.parts.flatMap((r, i) => (kept.has(nameOf(r)) ? [1 << i] : [])), join: true, whole: { mode, ...(targets > 1 ? { targets } : {}), edit: st.id, boxes } };
}
