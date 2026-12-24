// The boolean tool (`dec_boolean_cut`): ONE tool, whatever it is opened from. Each body taken into it is marked + (it adds) or − (it cuts), and three switches say what is done with what they make: Fuse positive
// (the solid bodies are joined into one), Delete negative (what the − bodies leave is thrown away), Cut at intersections (every body is split where it crosses another). Add, Subtract, Intersect and Parts in
// the menu are only the state it starts in. Where every body is −, what all of them share counts as solid: Delete negative then leaves the intersection.
// What the common settings ask for is written as the plain `combine` step it always was (`add`, `subtract`, `intersect`); only the rest needs the step's `marks` mode. Older files open as before.
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import type { Scene, Step } from "../operation/scene.ts";
import { nextId } from "../operation/scene.ts";
import type { Command } from "../operation/commands.ts";

export type BooleanPreset = "add" | "subtract" | "intersect" | "parts"; // ("add": only an Add step opened again; the menu's Add is made at once)
export type BooleanSwitch = "fuse" | "discard" | "split";
type Box = { min: readonly number[]; max: readonly number[] };

export interface CutState {
  /** what it was opened as: its name and icon, and how a body taken in is marked */
  preset: BooleanPreset;
  /** the bodies taken in, in the order they were taken */
  bodies: Ref[];
  /** those of them that are marked − */
  minus: Ref[];
  /** Fuse positive, Delete negative, Cut at intersections */
  fuse: boolean;
  discard: boolean;
  split: boolean;
  /** the step that is opened again and changed in place; `boxes`: where its bodies stood before it (a body it used up is not in the model as shown), in the order of `bodies` */
  edit?: string;
  boxes?: (Box | null)[];
  /** as the step was when opened (`cutKey`): with nothing changed nothing is recorded */
  was?: string;
  /** what was deleted of the step's since (`drop`, `skip`), carried through a change */
  carry?: Record<string, string>;
}

export interface CutPart { mask: number; at: Vec3; label: string; tip: string; /** marked + */ kept: boolean; title?: string }

/** What the tool is called on the screen, by what it was opened as. */
export const BOOLEAN_LABEL: Record<BooleanPreset, string> = { add: "Add", subtract: "Subtract", intersect: "Intersect", parts: "Parts" };
/** The words of a body's mark (`dec_standard_terms`). */
export const MARK_WORDS = {
  adds: "Adds (click to make it cut)",
  cuts: "Cuts (click to make it add)",
  plus: "adds",
  minus: "cuts",
};
export const SWITCH_WORDS: Record<BooleanSwitch, { label: string; title: string }> = {
  fuse: { label: "Fuse positive", title: "Join the + bodies into one" },
  discard: { label: "Delete negative", title: "Delete what the − bodies leave" },
  split: { label: "Cut at intersections", title: "Split bodies where they cross" },
};

/** The tool as each item of the menu opens it. Subtract: the first body adds and the others cut it. Intersect and Parts: all of them cut. */
export const startBoolean = (preset: BooleanPreset, bodies: Ref[]): CutState => ({ preset, bodies, minus: preset === "add" ? [] : preset === "subtract" ? bodies.slice(1) : [...bodies], fuse: preset === "add", discard: preset !== "parts", split: preset === "parts" });

/** A body clicked while the tool is up: taken in, or taken out again. In a Subtract the first is the one that adds. */
export function toggleCutBody(cut: CutState, body: Ref): CutState {
  if (cut.bodies.includes(body)) return { ...cut, bodies: cut.bodies.filter((r) => r !== body), minus: cut.minus.filter((r) => r !== body) };
  const adds = cut.preset === "subtract" && cut.bodies.every((r) => cut.minus.includes(r));
  return { ...cut, bodies: [...cut.bodies, body], minus: adds ? cut.minus : [...cut.minus, body] };
}
/** A body's mark turned over. */
export const flipMark = (cut: CutState, body: Ref): CutState => ({ ...cut, minus: cut.minus.includes(body) ? cut.minus.filter((r) => r !== body) : [...cut.minus, body] });
export const flipSwitch = (cut: CutState, which: BooleanSwitch): CutState => ({ ...cut, [which]: !cut[which] });
/** What the step would be made of, as one string (the order of the bodies counts: the first names the result). */
export const cutKey = (c: CutState): string => JSON.stringify([c.bodies, c.bodies.filter((r) => c.minus.includes(r)), c.fuse, c.discard, c.split]);

const bodyBox = (sc: Scene, ref: Ref): Box | null => { const b = sc.parts[ref]; return b?.kind === "body" && b.bbox ? b.bbox : null; };
const centre = (b: Box): Vec3 => [0, 1, 2].map((i) => (b.min[i]! + b.max[i]!) / 2) as unknown as Vec3;
/** Where the mark of one body stands: its middle, moved away from where the other bodies meet it, so it is on the part that is only its own. */
function alone(mine: Box, others: Box[]): Vec3 {
  const c = centre(mine);
  if (!others.length) return c;
  const meet = centre({ min: [0, 1, 2].map((a) => Math.min(...others.map((b) => Math.max(b.min[a]!, mine.min[a]!)))), max: [0, 1, 2].map((a) => Math.max(...others.map((b) => Math.min(b.max[a]!, mine.max[a]!)))) });
  const d = [c[0] - meet[0], c[1] - meet[1], c[2] - meet[2]];
  const len = Math.hypot(d[0]!, d[1]!, d[2]!) || 1;
  const half = Math.hypot(mine.max[0]! - mine.min[0]!, mine.max[1]! - mine.min[1]!, mine.max[2]! - mine.min[2]!) / 2;
  return [c[0] + (d[0]! / len) * half * 0.45, c[1] + (d[1]! / len) * half * 0.45, c[2] + (d[2]! / len) * half * 0.45];
}

/** The + or − on every body taken in (`mask`: the body's own bit, 1 for the first). A body with no box, one that is not there any more, has none. */
export function cutParts(sc: Scene, cut: CutState): CutPart[] {
  const all = cut.bodies.map((r, i) => cut.boxes?.[i] ?? bodyBox(sc, r));
  return cut.bodies.flatMap((r, i): CutPart[] => {
    const mine = all[i];
    if (!mine || i > 30) return [];
    const kept = !cut.minus.includes(r);
    return [{ mask: 1 << i, at: alone(mine, all.filter((b, k): b is Box => !!b && k !== i)), label: "", tip: "", kept, title: kept ? MARK_WORDS.adds : MARK_WORDS.cuts }];
  });
}

/** The name a step gives a body (`b/<name>/o`), or "" for what is no such name. */
const nameOf = (r: Ref): string => (r.startsWith("b/") ? r.split("/")[1]! : "");
const listOf = (v: number | string | undefined): string[] => String(v ?? "").split(",").filter(Boolean);

/** The step the marks and switches ask for; null when there is nothing to make yet (fewer than two bodies, or all adding with nothing to do to them). */
export function cutStep(sc: Scene, cut: CutState): Command | null {
  if (cut.bodies.length < 2) return null;
  const adders = cut.bodies.filter((r) => !cut.minus.includes(r)), cutters = cut.bodies.filter((r) => cut.minus.includes(r));
  if (!cut.split && !cutters.length && !cut.fuse) return null;
  const names = (rs: Ref[]) => rs.map(nameOf).filter(Boolean).join(",");
  let parts = [...adders, ...cutters];
  let params: Record<string, number | string>;
  if (!cut.split && !cutters.length) params = { mode: "add" };
  else if (!cut.split && !adders.length) params = { mode: "intersect", ...(cut.discard ? {} : { kept: names(cutters) }) };
  else if (!cut.split && (!cut.fuse || adders.length === 1)) params = { mode: "subtract", ...(adders.length > 1 ? { targets: adders.length } : {}), ...(cut.discard ? {} : { kept: names(cutters) }) };
  else params = { mode: "marks", minus: names(cutters), fuse: cut.fuse ? 1 : 0, discard: cut.discard ? 1 : 0, split: cut.split ? 1 : 0 };
  if (cut.edit) return { type: "setStepParams", id: cut.edit, parts, params: { ...cut.carry, ...params }, replace: true };
  return { type: "addStep", step: { id: nextId(sc, "s"), type: "combine", parts, params } };
}

/** The bodies a `subtract`, `intersect` or `marks` step leaves whole beside its result, by the names the step gives them. An older file says `keep: 1`: every body but the one that stays. A body deleted since (`drop`) is not kept. */
export function keptBodies(st: Pick<Step, "parts" | "params">): string[] {
  const mode = st.params.mode;
  const names = st.parts.map(nameOf);
  const dropped = new Set(listOf(st.params.drop));
  if (mode === "marks") {
    const minus = new Set(listOf(st.params.minus));
    return Number(st.params.split) === 1 || Number(st.params.discard) === 1 ? [] : names.filter((n) => minus.has(n) && !dropped.has(n));
  }
  if (mode !== "subtract" && mode !== "intersect") return [];
  const targets = mode === "subtract" ? Math.max(1, Math.min(Number(st.params.targets) || 1, names.length - 1)) : 1;
  const listed = new Set(listOf(st.params.kept));
  const old = Number(st.params.keep) === 1;
  return names.filter((n, i) => !!n && !dropped.has(n) && ((old && i >= targets) || (listed.has(n) && (mode === "intersect" || i >= targets))));
}

/**
 * The body a step leaves its result under, by the name the step gives it, as the engine names it (`combine` in `interpreter.mjs`, `stays`): the first body of the step, but for an Intersect that keeps bodies by
 * name the first that is not kept (a kept body goes on under its own name; one kept and deleted since still counts as kept). Null when every body of an Intersect is kept: the overlap is a new body, named by the step.
 */
export function resultBody(st: Pick<Step, "parts" | "params">): string | null {
  const names = st.parts.map(nameOf);
  const listed = Number(st.params.keep) === 1 ? [] : listOf(st.params.kept);
  return st.params.mode === "intersect" && listed.length ? names.find((n) => !!n && !listed.includes(n)) ?? null : names[0] || null;
}

/** A boolean step opened again: its marks and switches as they were, to be changed in place. `before`: the model just before the step, where the bodies it used up still stand. An Add opens with every body at plus and Fuse positive on. */
export function reopenBooleanStep(before: Scene, st: Step): CutState | null {
  const mode = st.params.mode;
  if (st.type !== "combine" || (mode !== "add" && mode !== "subtract" && mode !== "intersect" && mode !== "marks")) return null;
  const bodies = [...st.parts];
  if (mode === "add" && bodies.length < 2) return null;
  const targets = Math.max(1, Math.min(Number(st.params.targets) || 1, bodies.length - 1));
  const listed = new Set(listOf(st.params.minus));
  const minus = mode === "add" ? [] : mode === "intersect" ? bodies : mode === "subtract" ? bodies.slice(targets) : bodies.filter((r) => listed.has(nameOf(r)));
  const marks = mode === "marks";
  const split = marks && Number(st.params.split) === 1;
  const keptAny = listOf(st.params.kept).length > 0 || Number(st.params.keep) === 1;
  // (a body is named `b/<name>/o` by the step whatever it is called in the model shown: found before the step by that name)
  const boxes = bodies.map((r) => { const n = nameOf(r); const b = Object.values(before.parts).find((p) => p.kind === "body" && (p.ref === r || p.id === n)); return b?.kind === "body" && b.bbox ? b.bbox : null; });
  const carry = Object.fromEntries(["drop", "skip"].filter((k) => st.params[k] !== undefined).map((k) => [k, String(st.params[k])]));
  const state: CutState = { preset: split ? "parts" : mode === "add" ? "add" : mode === "intersect" ? "intersect" : "subtract", bodies, minus, fuse: mode === "add" || (marks && Number(st.params.fuse) === 1), discard: marks ? Number(st.params.discard) === 1 : !keptAny, split, edit: st.id, boxes, carry };
  return { ...state, was: cutKey(state) };
}
