// Undo and redo: a cursor over a list of commands. The scene at the cursor is the base scene with the commands up to the cursor applied
// (blueprint section 8: "append-only with a cursor"). Doing something after an undo drops the undone tail, as usual.
import type { Result } from "../shared/result.ts";
import { ok, err } from "../shared/result.ts";
import type { Scene } from "./scene.ts";
import type { Part } from "./part.ts";
import { emptyScene } from "./scene.ts";
import type { Command } from "./commands.ts";
import { apply } from "./commands.ts";

export interface History {
  readonly base: Scene;
  readonly commands: readonly Command[];
  readonly cursor: number;
  /** The scene at the cursor (kept so reading it is free). */
  readonly scene: Scene;
  /** Scenes after each command so far (index i = after the first i commands), so undo and redo do not replay. */
  readonly snapshots: readonly Scene[];
  /** Applied to every scene after a command (the compiler: solve, body parts, derived faces), so commands always see the whole scene. Must be deterministic. */
  readonly derive: (s: Scene) => Scene;
  /** what is done at an earlier cursor goes in at the cursor and the steps after it are made again, instead of dropping them (`dec_insert_step`); only while the cursor is before the end */
  readonly inserting?: boolean;
  /** what Ctrl+Z took off the end (`in_2023`), the last undone last, each with the scene it had made: Ctrl+Y puts them back; anything else that is done forgets them. They are not in `commands`, so the list of steps does not show them. */
  readonly undone?: readonly { c: Command; scene: Scene; /** the command put the last one in its place (a step opened again and made again): Ctrl+Y does the same */ swap?: true; /** where in the list it was taken from, when that was not the end (a change made in the middle): Ctrl+Y puts it back there and the commands after it are made again */ at?: number }[];
  /**
   * When each command of the list was done, where that is not the order of the list (`in_2578`, `in_2741`): a number for each command, a later thing done having a greater one. A change made in the middle of the
   * list (a number of an earlier step changed by its pencil, a step made at the bar of the History list) stands before commands that were done before it, and Ctrl+Z at the end takes back the thing last done, not
   * the last of the list. Absent while the list is in the order it was done (every history before this, and every file saved before it). It may be longer than `commands` where the end of the list was cut off
   * (`dropRedo`): only its first `commands.length` numbers are read (`doneOrder`). Saved in the file (`operation/file.ts`).
   */
  readonly order?: readonly number[];
  /** the step an operation opened again took out and made again, with its scene (`in_2578`): Ctrl+Z at the end puts it back where the new one was, so the old number is not lost; `done` is when the old one was done (`order`) */
  readonly replaced?: { readonly c: Command; readonly scene: Scene; readonly done?: number };
  /** the commands that could not be made again after something before them was changed, each with why (`in_2006`): they stay in the list, do nothing, and are tried again whenever the history is made again
   *  from before them, so putting the change right brings them back. Absent when there are none. */
  readonly failed?: ReadonlyMap<Command, string>;
  /** the steps after a change in the middle were made again where the kernel's answers for each step may not have been at hand, and they read the body (`in_2102`): the kernel's thread is asked to make them again (`settled`) */
  readonly unsettled?: true;
}
/** The commands that make a scene of the body they read: they name it (`body/`). */
const readBody = (cs: readonly Command[]): boolean => cs.some((c) => JSON.stringify(c).includes("body/"));
/** The failures that are still about a command of the list. */
const keptFailed = (was: ReadonlyMap<Command, string> | undefined, commands: readonly Command[], more?: Map<Command, string>): { failed?: ReadonlyMap<Command, string> } => {
  const out = new Map<Command, string>(more);
  if (was) for (const c of commands) { const why = was.get(c); if (why !== undefined && !out.has(c)) out.set(c, why); }
  return out.size ? { failed: out } : {};
};

/** When each command of the list was done (`History.order`): a number for each, the list's own order where nothing was done in the middle. */
export function doneOrder(h: Pick<History, "commands" | "order">): number[] {
  const n = h.commands.length;
  return h.order && h.order.length >= n ? h.order.slice(0, n) : h.commands.map((_, i) => i);
}
/** The number for a thing done now: after every one of `order`. */
const doneNow = (order: readonly number[]): number => order.reduce((a, b) => Math.max(a, b), -1) + 1;
/** The place in the list of the command last done, or -1 in an empty list. */
const lastDone = (order: readonly number[]): number => order.reduce((best, v, i) => (best < 0 || v > order[best]! ? i : best), -1);
/** `order` as a history keeps it: not kept while it is the order of the list. */
const keptOrder = (order: readonly number[]): { order: readonly number[] | undefined } => ({ order: order.every((v, i) => i === 0 || v > order[i - 1]!) ? undefined : order });

/**
 * How many of the latest snapshots are kept whole. The older ones lose their body parts (the faces, edges and corners of the kernel's answer: most of a scene, and each snapshot had its own): a model of a hundred parts held
 * 385 MB of scenes (175 parts, a gigabyte), growing as the square of the steps. Going back to one makes its bodies again from the kernel (`sceneAt`), as the kernel keeps its answers for the graphs it has seen (`in_899`).
 */
const KEEP_WHOLE = 30;
export const lean = (s: Scene): Scene => {
  if (s.lean) return s;
  const parts: Record<string, Part> = {};
  for (const p of Object.values(s.parts)) if (p.origin !== "body") parts[p.ref] = p;
  return { ...s, parts, lean: true };
};
/**
 * The most parts the whole snapshots may hold together (`in_1000`): thirty whole snapshots of a scene of a hundred thousand parts (ten spur gears: 290 faces each) were 400 MB, and thirty gears 1.7 GB; the newest two are always whole,
 * and the others while they are within the number of snapshots and of parts.
 */
let WHOLE_PARTS = 150000;
/** (for tests) the budget of parts for the whole snapshots */
export function setWholeBudget(n: number): void { WHOLE_PARTS = n; }
const partsKept = new WeakMap<Scene, number>();
const partsIn = (s: Scene): number => { let n = partsKept.get(s); if (n === undefined) { n = Object.keys(s.parts).length; partsKept.set(s, n); } return n; };
/** The snapshots with the ones that have left the whole ones (by their number or by the parts they hold) made lean. */
const thin = (snapshots: readonly Scene[]): Scene[] => {
  const out = [...snapshots];
  let held = 0;
  for (let i = out.length - 1; i > 0; i--) {
    const sc = out[i]!;
    if (sc.lean) break; // (all the older ones are lean already)
    const fromEnd = out.length - 1 - i;
    held += partsIn(sc);
    if (fromEnd >= 2 && (fromEnd > KEEP_WHOLE || held > WHOLE_PARTS)) out[i] = lean(sc);
  }
  return out;
};
/** The scene after the first `i` commands, whole: a lean one has its body parts made again. */
export function sceneAt(h: History, i: number): Scene {
  const kept = h.snapshots[i] ?? h.base;
  if (!kept.lean) return kept;
  const { lean: _l, ...whole } = kept as Scene & { lean?: boolean };
  return h.derive(whole as Scene); // (derived as it is made whole, not copied after: the compiler keeps its outcome by the very scene it made, which a session reads; a copy had none, and going to a step this old stopped the page, `in_2102`)
}
/** The scene kept for a cursor; while inserting, with the counter of the whole history, so what is made there gets ids no later step has (`dec_insert_step`). */
export function shown(h: History, scene: Scene): Scene {
  if (!h.inserting) return scene;
  const end = h.snapshots[h.commands.length]?.counter ?? scene.counter;
  return end > scene.counter ? h.derive({ ...scene, counter: end }) : scene; // (derived: the compile result is kept by the scene it was made for)
}

export function newHistory(base: Scene = emptyScene(), derive: (s: Scene) => Scene = (s) => s): History {
  const first = derive(base);
  return { base, commands: [], cursor: 0, scene: first, snapshots: [first], derive };
}

/** A command that moves steps in the list (`moveSteps`, `dec_feature_history_rows`), by itself or in a batch. */
export const movesSteps = (c: Command): boolean => c.type === "moveSteps" || (c.type === "batch" && c.commands.some(movesSteps));
/** What is said when a change at an earlier step is refused because a step was moved in the list after that point (`dec_feature_history_rows`, after review). */
export const MOVED_LATER = {
  lost: "a step was moved in the History list after this point, and that move could not be made again with this change: go to the last step and make the change there",
  before: "a step was moved in the History list after this point, and what is made here would come to stand before a step it is made after: go to the last step and make it there",
} as const;
/**
 * A change put in before a move of steps (`moveSteps` among the commands made again after it) is checked against what the move does to it; the words of the refusal, or null. A move is recorded as "these steps
 * before that one" and made again as written, so (1) with one of its steps taken out before it, it cannot be made and the order of the later steps would change with nothing said, and (2) a step made at the
 * earlier point is put after the steps that were there, and the move can then carry one of those past it: a fillet would stand before the step whose edges it rounds. Both are refused here, before anything is
 * kept, as the History list refuses a drag (`in_2705`). A move that had failed already is not this change's doing.
 */
function movedOver(h: History, at: Scene, end: Scene, tail: readonly Command[], failed: ReadonlyMap<Command, string>): string | null {
  if (!tail.some(movesSteps)) return null;
  if ([...failed.keys()].some((c) => movesSteps(c) && !h.failed?.has(c))) return MOVED_LATER.lost;
  const was = new Set(h.scene.steps.map((x) => x.id)), place = new Map(end.steps.map((x, i) => [x.id, i]));
  let last = -1; // (the place, in the list as it comes out, of the last of the steps so far)
  for (const st of at.steps) {
    const p = place.get(st.id);
    if (p === undefined) continue;
    if (!was.has(st.id) && p < last) return MOVED_LATER.before;
    last = Math.max(last, p);
  }
  return null;
}
/** Whether the steps of the model after the first `c` commands are the first steps of the list as it is at the end, in its order: a point the bar of the History list can stand at (`dec_history_navigation`). */
export function standsAsList(h: History, c: number): boolean {
  const end = (h.snapshots[h.commands.length] ?? h.scene).steps, at = (h.snapshots[c] ?? h.base).steps;
  return at.length <= end.length && at.every((x, i) => x.id === end[i]!.id);
}
/**
 * The point of the history at which the model is made of the first `n` steps of the list as it is at the end, and nothing else: the latest such, so with what was changed about those steps since. -1 when the
 * model never stood so: a step was moved across that place in the list later (`moveSteps`), and the commands, which are the record of what was done, have no point between the two.
 */
export function cursorOfList(h: History, n: number): number {
  for (let c = h.commands.length; c >= 0; c--) if ((h.snapshots[c] ?? h.base).steps.length === n && standsAsList(h, c)) return c;
  return -1;
}

/** The commands of `tail` made again on `scene`: the scenes after each. One that cannot be made is left as it is in the list and does nothing (the scene after it is the scene before it); why is put in `failed`. */
function remake(h: History, scene: Scene, tail: readonly Command[], failed: Map<Command, string>): Scene[] {
  const out: Scene[] = [];
  for (const c of tail) {
    const r = apply(scene, c);
    if (r.ok) scene = h.derive(r.value); else failed.set(c, r.error);
    out.push(scene);
  }
  return out;
}
/**
 * A command done at an earlier cursor, put in at the cursor with the commands after it made again on top of it (`dec_insert_step`). A later command that cannot be made again does not refuse the change
 * (`in_2006`; it did): it is kept, marked as failed with its reason, and tried again the next time. The one refusal is about a move of steps among those later commands (`movedOver`).
 */
function insertExec(h: History, c: Command): Result<History> {
  const tail = h.commands.slice(h.cursor);
  const first = apply(h.scene, c);
  if (!first.ok) return first;
  const at = h.derive(first.value);
  const failed = new Map<Command, string>();
  const made = remake(h, at, tail, failed);
  // (a step was moved in the list after this point: the change is refused, with why, when the move cannot be made again on it or would carry a step past what was made here, `dec_feature_history_rows`)
  const moved = movedOver(h, at, made[made.length - 1] ?? at, tail, failed);
  if (moved !== null) return err(moved);
  const snapshots = [...h.snapshots.slice(0, h.cursor + 1), at, ...made];
  // the model that is shown is the one at the cursor: it is worked out once more, last, so that the newest thing asked of the kernel is the model shown and not the end of the history (`in_1995`: let go, the body
  // stood without the step just made, "still being worked out", until something else was done)
  if (tail.length) snapshots[h.cursor + 1] = h.derive({ ...first.value });
  const commands = [...h.commands.slice(0, h.cursor), c, ...tail];
  const order = doneOrder(h);
  const here: History = { ...h, undone: undefined, replaced: undefined, ...keptOrder([...order.slice(0, h.cursor), doneNow(order), ...order.slice(h.cursor)]), commands, snapshots: thin(snapshots), cursor: h.cursor + 1, failed: undefined, ...keptFailed(h.failed, commands.slice(0, h.cursor), failed), ...(readBody(tail) ? { unsettled: true as const } : {}) };
  return ok({ ...here, scene: shown(here, sceneAt(here, h.cursor + 1)) });
}
/**
 * What was just done is taken out for good, to be done again another way: an operation that replaces the step it made (`in_2006`). At the end of the history, or after an undo, this is an undo: what is done next
 * drops it. While inserting it is taken out of the list and the commands after it are made again without it; an undo there left it as the first of the commands after, so the step was made twice, or the old
 * number came back over the new one.
 */
export function takeBack(h: History, keepOld = false): History {
  if (!canUndo(h)) return h;
  if (!h.inserting || h.cursor >= h.commands.length) {
    const back = undo(h);
    return keepOld && !h.replaced && h.cursor >= h.commands.length ? { ...back, replaced: { c: h.commands[h.cursor - 1]!, scene: h.scene, done: doneOrder(h)[h.cursor - 1]! } } : back; // (a step opened again: the old one is kept to be put back by Ctrl+Z, `in_2578`)
  }
  const tail = h.commands.slice(h.cursor);
  const failed = new Map<Command, string>();
  const before = sceneAt(h, h.cursor - 1);
  const snapshots = [...h.snapshots.slice(0, h.cursor), ...remake(h, before, tail, failed)];
  const commands = [...h.commands.slice(0, h.cursor - 1), ...tail];
  const order = doneOrder(h);
  const here: History = { ...h, undone: undefined, replaced: undefined, ...keptOrder([...order.slice(0, h.cursor - 1), ...order.slice(h.cursor)]), commands, snapshots: thin(snapshots), cursor: h.cursor - 1, failed: undefined, ...keptFailed(h.failed, commands.slice(0, h.cursor - 1), failed), ...(readBody(tail) ? { unsettled: true as const } : {}) };
  return { ...here, scene: shown(here, sceneAt(here, h.cursor - 1)) };
}

/**
 * The history with the scenes the kernel's thread made for each command (`in_2102`, `kernel.replay`): they are lean, as the old ones of any history are, and the scene at the cursor is made whole from its own. The commands, what
 * is undone and what failed stay as they are; only what was made again over a kernel that may not have had its answers is taken from the thread.
 */
export function settled(h: History, snapshots: readonly Scene[]): History | null {
  if (snapshots.length !== h.commands.length + 1) return null;
  const { unsettled: _u, ...rest } = h;
  const leaned = snapshots.map((s) => (s.lean ? s : { ...s, lean: true as const }));
  const { lean: _l, ...whole } = leaned[h.cursor]! as Scene & { lean?: true };
  const next: History = { ...rest, snapshots: leaned, scene: h.scene };
  return { ...next, scene: shown(next, h.derive(whole as Scene)) };
}

/**
 * A command of the list replaced by the same command with something the kernel found written into it (the answer to whether a cut came out of the far side, `dec_feature_through_cut`): the list keeps its length,
 * its cursor and what was undone, so it is not a step of its own and Ctrl+Z does not see it. `patch` makes the same change in a scene (and gives the very scene back when it has nothing to change); it is made in
 * the scenes after the command, up to the one before the command at `upto` (the next that sets the same thing again), in the scene shown, and in the scenes kept for redo that do not set it themselves
 * (`stops`). The scene shown is derived again, so its outcome is the one for the amended step; the others are left lean and are derived when they are gone to.
 */
export function amend(h: History, index: number, c: Command, patch: (s: Scene) => Scene, upto: number = h.commands.length, stops: (c: Command) => boolean = () => false): History {
  if (index < 0 || index >= h.commands.length || index >= h.cursor) return h;
  const old = h.commands[index]!;
  const commands = h.commands.map((x, i) => (i === index ? c : x));
  const whole = (s: Scene): Scene => { if (!s.lean) return s; const { lean: _l, ...rest } = s as Scene & { lean?: boolean }; return rest as Scene; };
  const snapshots = h.snapshots.map((s, i) => { if (i <= index || i > upto || i === h.cursor) return s; const p = patch(s); return p === s ? s : lean(p); });
  // what Ctrl+Z took off the end is put back last first: the scenes kept for it are amended until one of its commands sets the thing itself
  let undone = h.undone;
  if (undone?.length && h.cursor === h.commands.length && upto >= h.commands.length) {
    const out = [...undone];
    for (let i = out.length - 1; i >= 0; i--) {
      if (stops(out[i]!.c)) break;
      const p = patch(out[i]!.scene);
      if (p !== out[i]!.scene) out[i] = { ...out[i]!, scene: h.derive(whole(p)) };
    }
    undone = out;
  }
  let replaced = h.replaced;
  if (replaced && !stops(replaced.c) && index < h.cursor - 1) { const p = patch(replaced.scene); if (p !== replaced.scene) replaced = { c: replaced.c, scene: h.derive(whole(p)) }; }
  // (the scene shown is derived last, so the newest thing asked of the kernel is the model shown, `in_1995`)
  const here = patch(h.scene);
  const scene = here === h.scene ? h.scene : h.derive(whole(here));
  if (scene !== h.scene && h.cursor < snapshots.length) snapshots[h.cursor] = scene;
  let failed = h.failed;
  if (failed?.has(old)) { const m = new Map(failed); m.set(c, m.get(old)!); m.delete(old); failed = m; }
  return { ...h, commands, snapshots, scene, ...(undone ? { undone } : {}), ...(replaced ? { replaced } : {}), ...(failed ? { failed } : {}) };
}

export function exec(h: History, c: Command): Result<History> {
  if (h.inserting && h.cursor < h.commands.length) return insertExec(h, c);
  const r = apply(h.scene, c);
  if (!r.ok) return r;
  const scene = h.derive(r.value);
  const order = doneOrder(h); // (the number of the new command is after every one of the list, those dropped here too: a step taken out to be made again keeps its own, `replaced.done`)
  return ok({
    derive: h.derive,
    base: h.base,
    commands: [...h.commands.slice(0, h.cursor), c],
    cursor: h.cursor + 1,
    ...(h.order ? keptOrder([...order.slice(0, h.cursor), doneNow(order)]) : {}),
    ...(h.replaced && h.cursor === h.commands.length - 1 ? { replaced: h.replaced } : {}), // (the step taken out to be made again: kept with the one that takes its place)
    ...keptFailed(h.failed, h.commands.slice(0, h.cursor)),
    scene,
    snapshots: thin([...h.snapshots.slice(0, h.cursor + 1), scene]),
  });
}
/** Turn inserting on or off (only before the end of the history: at the end every step is added there anyway). */
export function toggleInsert(h: History): History {
  if (h.cursor >= h.commands.length) return h.inserting ? { ...h, inserting: false } : h;
  const on = !h.inserting;
  const next = { ...h, inserting: on };
  return { ...next, scene: shown(next, sceneAt(h, h.cursor)) };
}
export const canUndo = (h: History) => h.cursor > 0;
export const canRedo = (h: History) => h.cursor < h.commands.length;
export const undo = (h: History): History => (canUndo(h) ? { ...h, cursor: h.cursor - 1, scene: shown(h, sceneAt(h, h.cursor - 1)) } : h);
export const redo = (h: History): History => { if (!canRedo(h)) return h; const n = { ...h, cursor: h.cursor + 1, ...(h.cursor + 1 >= h.commands.length ? { inserting: false } : {}) }; return { ...n, scene: shown(n, h.snapshots[h.cursor + 1] ? sceneAt(h, h.cursor + 1) : h.scene) }; };

/**
 * Undo as the person means it (`in_2023`): at the end of the history the thing last done is taken off the list (and kept for redo), so the History shows it gone, not faded. That is the last command of the list,
 * or, where things were done in the middle since (`order`: a number of an earlier step changed by its pencil, a step made at the bar of the History list), the command that was done last, wherever it stands:
 * it is taken out there and the commands after it are made again without it (`in_2578`, `in_2741`: one such place was remembered, and the next command forgot it, so Ctrl+Z took the end of the list and left the
 * change standing). At an earlier step gone to from the list it is the cursor that goes back, as before: the steps after it are still to come.
 */
export const undoOff = (h: History): History => {
  if (!canUndo(h)) return h;
  if (h.cursor < h.commands.length || h.inserting) return undo(h);
  const order = doneOrder(h), i = lastDone(order), end = h.commands.length - 1;
  if (h.replaced && i === end) { // a step that was opened again and made again: the old one comes back in its place (`in_2578`), with the time it was done
    const was = h.replaced, mine = h.commands[h.cursor - 1]!;
    const n: History = { ...h, commands: [...h.commands.slice(0, -1), was.c], snapshots: thin([...h.snapshots.slice(0, h.cursor), was.scene]), replaced: undefined, ...keptOrder([...order.slice(0, -1), was.done ?? order[end]!]), undone: [...(h.undone ?? []), { c: mine, scene: h.scene, swap: true }] };
    return { ...n, scene: was.scene };
  }
  if (i < end) { // the thing last done is in the middle (a number of an earlier step): that is what Ctrl+Z takes back, the commands after it are made again without it (`in_2578`)
    const c = h.commands[i]!, tail = h.commands.slice(i + 1);
    const before = sceneAt(h, i), failed = new Map<Command, string>();
    const snapshots = [...h.snapshots.slice(0, i + 1), ...remake(h, before, tail, failed)];
    const commands = [...h.commands.slice(0, i), ...tail];
    const n: History = { ...h, commands, snapshots: thin(snapshots), cursor: commands.length, replaced: undefined, ...keptOrder([...order.slice(0, i), ...order.slice(i + 1)]), failed: undefined, ...keptFailed(h.failed, commands.slice(0, i), failed), undone: [...(h.undone ?? []), { c, scene: h.scene, at: i }], ...(readBody(tail) ? { unsettled: true as const } : {}) };
    return { ...n, scene: sceneAt(n, commands.length) };
  }
  const c = h.commands[h.cursor - 1]!;
  const before = sceneAt(h, h.cursor - 1);
  const n: History = { ...h, commands: h.commands.slice(0, -1), snapshots: h.snapshots.slice(0, h.cursor), cursor: h.cursor - 1, ...keptOrder(order.slice(0, -1)), undone: [...(h.undone ?? []), { c, scene: h.scene }] };
  return { ...n, scene: shown(n, before) };
};
/** Redo: what Ctrl+Z took off is put back where it was, the last taken off first (it is then the thing last done); at an earlier step the cursor goes forward. */
export const redoOn = (h: History): History => {
  if (h.cursor < h.commands.length) return redo(h);
  const last = h.undone?.at(-1);
  if (!last) return h;
  const rest = h.undone!.slice(0, -1);
  const order = doneOrder(h);
  if (last.swap && h.commands.length) { // Ctrl+Y of a step that was opened again: the new one takes the old one's place again
    const old = h.commands[h.cursor - 1]!;
    const n: History = { ...h, commands: [...h.commands.slice(0, -1), last.c], snapshots: thin([...h.snapshots.slice(0, h.cursor), last.scene]), replaced: { c: old, scene: h.scene, done: order[h.cursor - 1]! }, ...keptOrder([...order.slice(0, -1), doneNow(order)]), undone: rest.length ? rest : undefined };
    return { ...n, scene: last.scene };
  }
  if (last.at !== undefined && last.at < h.commands.length) { // a change that was taken out of the middle goes back in there, and the commands after it are made again on it
    const i = last.at, tail = h.commands.slice(i), failed = new Map<Command, string>();
    const commands = [...h.commands.slice(0, i), last.c, ...tail];
    const snapshots = [...h.snapshots.slice(0, i + 1), ...remake(h, sceneAt(h, i), [last.c, ...tail], failed)];
    const n: History = { ...h, commands, snapshots: thin(snapshots), cursor: commands.length, replaced: undefined, ...keptOrder([...order.slice(0, i), doneNow(order), ...order.slice(i)]), failed: undefined, ...keptFailed(h.failed, commands.slice(0, i), failed), undone: rest.length ? rest : undefined, ...(readBody(tail) ? { unsettled: true as const } : {}) };
    return { ...n, scene: sceneAt(n, commands.length) };
  }
  const n: History = { ...h, commands: [...h.commands, last.c], snapshots: thin([...h.snapshots.slice(0, h.cursor + 1), last.scene]), cursor: h.cursor + 1, ...keptOrder([...order, doneNow(order)]), undone: rest.length ? rest : undefined };
  return { ...n, scene: last.scene };
};
export const canRedoOn = (h: History) => canRedo(h) || !!h.undone?.length;

/** The cursor moved to any point: the scene there is the one kept for it (`dec_history_navigation`); nothing is removed, so redo goes forward again. */
export const goTo = (h: History, cursor: number): History => { const c = Math.max(0, Math.min(h.commands.length, Math.round(cursor))); if (c === h.cursor) return h; const n = { ...h, cursor: c, ...(c >= h.commands.length ? { inserting: false } : {}) }; return { ...n, scene: shown(n, sceneAt(h, c)) }; };

/**
 * Rebuild a history from its saved commands (the file format stores the base and the command list).
 * The scene is derived (solved, its faces found, its bodies asked for) after every command by `exec`, which for a long history is most of the time of opening it (300 parts: 4.4 s, 1000: 33 s, the page frozen): here
 * the commands are applied one after another and the scene is derived only now and then and for the last few (`REPLAY_STEP`, `KEEP_WHOLE`); the snapshots between are lean and are derived when gone back to (`sceneAt`).
 * If a command does not apply to a scene that is not derived (it may name a part only the derivation makes) the whole is done again as it always was, so that nothing is refused that was not refused before (`in_997`).
 */
const REPLAY_STEP = 64;
/** The commands that add or move what they are given in a scene and read nothing the derivation makes (the faces, the derived lines): a history of nothing else can be applied without deriving after each. A scene derived afresh is not always what one derived step by step is for the others (a fixture's undo gave other faces), so any other command in the history takes the slow way (`deleteParts` in a batch gave other scenes in a fixture, so it is not here; moves were tried against every fixture and agree). */
const ADDING = new Set(["addPart", "addRelation", "addStep", "transformFigure", "movePart"]);
const adding = (c: Command): boolean => (c.type === "batch" ? c.commands.every(adding) : ADDING.has(c.type));
export function replay(base: Scene, commands: readonly Command[], cursor = commands.length, derive?: (s: Scene) => Scene, every = REPLAY_STEP): Result<History> {
  if (!derive || commands.length <= every || !commands.every(adding)) return replayEachStep(base, commands, cursor, derive);
  const d = derive;
  const first = newHistory(base, d);
  let scene = first.scene;
  const n = commands.length;
  const snapshots: Scene[] = [scene];
  for (let i = 0; i < n; i++) {
    const r = apply(scene, commands[i]!);
    if (!r.ok) return replayEachStep(base, commands, cursor, derive);
    const whole = i >= n - KEEP_WHOLE - 1, derived = whole || (i + 1) % every === 0;
    scene = derived ? d(r.value) : r.value;
    snapshots.push(whole ? scene : derived ? lean(scene) : { ...scene, lean: true }); // (a scene not derived has no body parts to take out)
  }
  let cur: History = { derive: d, base, commands: [...commands], cursor: n, scene, snapshots: thin(snapshots) };
  while (cur.cursor > cursor) cur = undo(cur);
  return ok(cur);
}
/** Every command made and the scene derived after each: what a history does as it is worked, and what `replay` falls back to. */
export function replayEachStep(base: Scene, commands: readonly Command[], cursor = commands.length, derive?: (s: Scene) => Scene): Result<History> {
  let h = newHistory(base, derive);
  for (const c of commands) {
    const r = exec(h, c);
    if (!r.ok) return r;
    h = r.value;
  }
  let cur = h;
  while (cur.cursor > cursor) cur = undo(cur);
  return ok(cur);
}
