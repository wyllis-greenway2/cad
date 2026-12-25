// Undo and redo: a cursor over a list of commands. The scene at the cursor is the base scene with the commands up to the cursor applied
// (blueprint section 8: "append-only with a cursor"). Doing something after an undo drops the undone tail, as usual.
import type { Result } from "../shared/result.ts";
import { ok, err } from "../shared/result.ts";
import type { Scene } from "./scene.ts";
import type { Part } from "./part.ts";
import { parseExpr, usesOf, evaluate } from "./parameters.ts";
import { emptyScene } from "./scene.ts";
import type { Command } from "./commands.ts";
import { apply, UNKNOWN_COMMAND } from "./commands.ts";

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
   * When each command of the list was done, where that is not the order of the list (`in_2578`, `in_2801`): a number for each command, a later thing done having a greater one. A change made in the middle of the
   * list (a number of an earlier step changed by its pencil, a step made at the bar of the History list) stands before commands that were done before it, and Ctrl+Z at the end takes back the thing last done, not
   * the last of the list. Absent while the list is in the order it was done (every history before this, and every file saved before it). It may be longer than `commands` where the end of the list was cut off
   * (`dropRedo`): only its first `commands.length` numbers are read (`doneOrder`). Saved in the file (`operation/file.ts`).
   */
  readonly order?: readonly number[];
  /**
   * The step each command of the list took the place of (`in_2578`, `in_2801` after review): a move, turn or scale opened again and made again is the old command taken out and a new one put where it stood, and
   * Ctrl+Z of the new one puts the old one back there, so the old number is not lost. Kept for every such command of the list for as long as it is in the list, wherever it stands (one was remembered, for the
   * last command of the list only, and the next command forgot it: Ctrl+Z then took the whole step). Not saved in the file. Absent when there are none.
   */
  readonly replaced?: ReadonlyMap<Command, Old>;
  /** the step `takeBack` has just taken out at `at`, until the command made in its place is in (`exec` at that cursor keeps it in `replaced`) or it is put back as it was (`putBack`: Esc) */
  readonly taken?: { readonly old: Old; readonly at: number };
  /** the commands that could not be made again after something before them was changed, each with why (`in_2006`): they stay in the list, do nothing, and are tried again whenever the history is made again
   *  from before them, so putting the change right brings them back. Absent when there are none. */
  readonly failed?: ReadonlyMap<Command, string>;
  /** the steps after a change in the middle were made again where the kernel's answers for each step may not have been at hand, and they read the body (`in_2102`): the kernel's thread is asked to make them again (`settled`) */
  readonly unsettled?: true;
}
/** A command that was taken out for another to be made in its place: when it was done (`History.order`), and the one it had itself taken the place of (a step opened again twice). */
export interface Old { readonly c: Command; readonly done: number; readonly old?: Old }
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
/** Where the thing last done stands in the list (`History.order`): the last command, or one in the middle where a change was made at an earlier step; -1 in an empty list. */
export const lastDoneAt = (h: Pick<History, "commands" | "order">): number => lastDone(doneOrder(h));
/** `order` as a history keeps it: not kept while it is the order of the list, unless a step that was taken out is remembered with its number (`pinned`: the numbers of the list must then stay the ones it was taken among). */
const keptOrder = (order: readonly number[], pinned = false): { order: readonly number[] | undefined } => ({ order: !pinned && order.every((v, i) => i === 0 || v > order[i - 1]!) ? undefined : order });
/** `replaced` for a list of commands: what is remembered for the commands that are still in it, and `add`. With the order as it is kept beside it (`keptOrder`). */
const keptOlds = (was: ReadonlyMap<Command, Old> | undefined, commands: readonly Command[], order: readonly number[], add?: readonly [Command, Old | undefined]): { replaced: ReadonlyMap<Command, Old> | undefined; order: readonly number[] | undefined } => {
  const out = new Map<Command, Old>();
  if (was?.size) for (const c of commands) { const o = was.get(c); if (o) out.set(c, o); }
  if (add?.[1]) out.set(add[0], add[1]);
  return { replaced: out.size ? out : undefined, ...keptOrder(order, out.size > 0) };
};
/** The step taken out at the cursor, waiting for the command made in its place (`History.taken`). */
const takenHere = (h: History): Old | undefined => (h.taken && h.taken.at === h.cursor ? h.taken.old : undefined);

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
function insertExec(h: History, asked: Command, back?: Old): Result<History> {
  const tail = h.commands.slice(h.cursor);
  const first = apply(h.scene, asked);
  if (!first.ok) return first;
  const c = keptStepIds(asked, h.scene, first.value);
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
  // (made in the place of a step that was taken out, it remembers that step, `replaced`; the step itself put back as it was, `back`, has the number it had: it is not a thing done now)
  const old = back ? back.old : takenHere(h);
  const done = back ? back.done : doneNow(old ? [...order, old.done] : order);
  const here: History = { ...h, undone: undefined, taken: undefined, ...keptOlds(h.replaced, commands, [...order.slice(0, h.cursor), done, ...order.slice(h.cursor)], [c, old]), commands, snapshots: thin(snapshots), cursor: h.cursor + 1, failed: undefined, ...keptFailed(h.failed, commands.slice(0, h.cursor), failed), ...(readBody(tail) ? { unsettled: true as const } : {}) };
  return ok({ ...here, scene: shown(here, sceneAt(here, h.cursor + 1)) });
}
/**
 * What was just done is taken out for good, to be done again another way: an operation that replaces the step it made (`in_2006`). At the end of the history, or after an undo, this is an undo: what is done next
 * drops it. While inserting it is taken out of the list and the commands after it are made again without it; an undo there left it as the first of the commands after, so the step was made twice, or the old
 * number came back over the new one.
 */
export function takeBack(h: History, keepOld = false): History {
  if (!canUndo(h)) return h;
  // a step opened again (`keepOld`): the old one is remembered, to be put back by Ctrl+Z (`in_2578`); the command made in its place and taken back to be made once more (the next drag) hands on the one it remembered
  const mine = h.commands[h.cursor - 1]!, was = h.replaced?.get(mine);
  const old: Old | undefined = keepOld ? { c: mine, done: doneOrder(h)[h.cursor - 1]!, ...(was ? { old: was } : {}) } : was;
  const taken = old ? { old, at: h.cursor - 1 } : undefined;
  if (!h.inserting || h.cursor >= h.commands.length) return { ...undo(h), taken: h.cursor >= h.commands.length ? taken : undefined };
  const tail = h.commands.slice(h.cursor);
  const failed = new Map<Command, string>();
  const before = sceneAt(h, h.cursor - 1);
  const snapshots = [...h.snapshots.slice(0, h.cursor), ...remake(h, before, tail, failed)];
  const commands = [...h.commands.slice(0, h.cursor - 1), ...tail];
  const order = doneOrder(h);
  const left = [...order.slice(0, h.cursor - 1), ...order.slice(h.cursor)]; // (kept as numbers while the step taken out waits with its own, `taken`)
  const here: History = { ...h, undone: undefined, ...((k) => ({ ...k, order: k.order ?? (taken ? left : undefined) }))(keptOlds(h.replaced, commands, left)), taken, commands, snapshots: thin(snapshots), cursor: h.cursor - 1, failed: undefined, ...keptFailed(h.failed, commands.slice(0, h.cursor - 1), failed), ...(readBody(tail) ? { unsettled: true as const } : {}) };
  return { ...here, scene: shown(here, sceneAt(here, h.cursor - 1)) };
}
/**
 * The step `takeBack` has just taken out is put back as it was (Esc on a move, turn or scale that was opened again and changed, `in_2140`): the same command where it stood, with the number it was done at, so it
 * does not count as a thing done now and Ctrl+Z does not take it before what was done after it (`in_2801` after review). Null when nothing is waiting at the cursor: the caller makes the old command as any other.
 */
export function putBack(h: History): Result<History> | null {
  const old = takenHere(h);
  return old ? place(h, old.c, old) : null;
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
  // (the step the command took the place of stays remembered for the command as it is now; it keeps no scene of its own to be amended: put back, it is made again on the scene before it, which is amended above)
  let replaced = h.replaced;
  if (replaced?.has(old)) { const m = new Map(replaced); m.set(c, m.get(old)!); m.delete(old); replaced = m; }
  // (the scene shown is derived last, so the newest thing asked of the kernel is the model shown, `in_1995`)
  const here = patch(h.scene);
  const scene = here === h.scene ? h.scene : h.derive(whole(here));
  if (scene !== h.scene && h.cursor < snapshots.length) snapshots[h.cursor] = scene;
  let failed = h.failed;
  if (failed?.has(old)) { const m = new Map(failed); m.set(c, m.get(old)!); m.delete(old); failed = m; }
  return { ...h, commands, snapshots, scene, ...(undone ? { undone } : {}), ...(replaced ? { replaced } : {}), ...(failed ? { failed } : {}) };
}

/** One thing the kernel found, to be written into the command at `index`: the arguments of one `amend`. */
export interface Amendment { readonly index: number; readonly command: (old: Command) => Command; readonly patch: (s: Scene) => Scene; readonly upto?: number; readonly stops?: (c: Command) => boolean }
/**
 * Several answers written in with one or two derives, only where that is known to give what `amend`, one answer at a time, gives; null where it is not, and the caller does it one at a time. One at a time, each derive takes
 * what the one before it made: the body parts, and whatever follows them (a sketch on a face, a hole on a face, a projection, a constraint to the body, the sketches' numbers), so a model with anything of that
 * kind can settle only over several derives. So: `alone` says the scene shown has nothing of that kind (`standsAlone`), and the derive must give back exactly the parts it began from, or, made a second time, the parts of the first. A scene kept for redo
 * that would have to be derived is not tried.
 */
export function amendAtOnce(h: History, list: readonly Amendment[], alone: (s: Scene) => boolean): History | null {
  if (list.some((a) => a.index < 0 || a.index >= h.commands.length || a.index >= h.cursor) || !alone(h.scene)) return null;
  const patched = (s: Scene, by: readonly Amendment[]): Scene => by.reduce((sc, a) => a.patch(sc), s);
  const end = (a: Amendment): number => a.upto ?? h.commands.length;
  if (h.undone?.length && h.cursor === h.commands.length) {
    let live = list.filter((a) => end(a) >= h.commands.length);
    for (let i = h.undone.length - 1; i >= 0 && live.length; i--) {
      live = live.filter((a) => !a.stops?.(h.undone![i]!.c));
      if (patched(h.undone[i]!.scene, live) !== h.undone[i]!.scene) return null;
    }
  }
  // (a second derive where the first moved something: the engine's body, made the first time with no rims of a body to put its corners on, moves by 1e-7 mm with them; then it stands, or one at a time it is)
  let scene = h.derive(patched(h.scene, list));
  if (!sameParts(h.scene, scene)) {
    const first = scene;
    scene = h.derive({ ...first });
    if (!sameParts(first, scene)) return null;
  }
  const commands = [...h.commands];
  let replaced = h.replaced, failed = h.failed;
  for (const a of list) {
    const old = commands[a.index]!, c = a.command(old);
    commands[a.index] = c;
    if (replaced?.has(old)) { const m = new Map(replaced); m.set(c, m.get(old)!); m.delete(old); replaced = m; }
    if (failed?.has(old)) { const m = new Map(failed); m.set(c, m.get(old)!); m.delete(old); failed = m; }
  }
  const snapshots = h.snapshots.map((s, i) => { if (i === h.cursor) return scene; const p = patched(s, list.filter((a) => i > a.index && i <= end(a))); return p === s ? s : lean(p); });
  return { ...h, commands, snapshots, scene, ...(replaced ? { replaced } : {}), ...(failed ? { failed } : {}) };
}
/** Whether a derive left what the next one reads as it was: every part (the body's too), the sketches' numbers, and what each cut was found to take and reach. */
function sameParts(a: Scene, b: Scene): boolean {
  const refs = Object.keys(a.parts);
  if (refs.length !== Object.keys(b.parts).length || a.sketchCount !== b.sketchCount) return false;
  if (!refs.every((r) => { const p = a.parts[r as keyof Scene["parts"]], q = b.parts[r as keyof Scene["parts"]]; return p === q || (!!q && JSON.stringify(p) === JSON.stringify(q)); })) return false;
  return JSON.stringify([a.sketchNames, a.cutOf, a.cutReach]) === JSON.stringify([b.sketchNames, b.cutOf, b.cutReach]);
}

/**
 * `c` with the ids of the steps it made written into it, when it is a gear or planetary command (alone or in a batch): these take their step ids from the scene's counter as they are applied, so made again
 * after a change put in before them (`remake`) their steps were renamed, and what named them lost them. A file saved before has none written: it is read as it was, and the ids that reading
 * gives are written in the same way.
 */
export function keptStepIds(c: Command, before: Scene, after: Scene): Command {
  const had = new Set(before.steps.map((x) => x.id));
  const made: Record<string, string> = {};
  const count = new Map<string, number>();
  for (const st of after.steps) {
    const gear = st.params.gear;
    if (typeof gear !== "string") continue;
    const i = count.get(gear) ?? 0;
    count.set(gear, i + 1);
    if (!had.has(st.id)) made[`${gear}/${i}`] = st.id;
  }
  for (const set of after.planetaries ?? []) for (const kind of ["carrierStep", "shellStep", "capStep"] as const) { const id = set[kind]; if (id && !had.has(id)) made[`${set.id}/${kind}`] = id; }
  if (!Object.keys(made).length) return c;
  const mark = (x: Command): Command => {
    if (x.type === "batch") { const list = x.commands.map(mark); return list.some((y, i) => y !== x.commands[i]) ? { ...x, commands: list } : x; }
    if (x.type !== "gear" && x.type !== "setGear" && x.type !== "planetary" && x.type !== "setPlanetary") return x;
    return Object.entries(made).every(([k, v]) => x.stepIds?.[k] === v) ? x : { ...x, stepIds: { ...x.stepIds, ...made } }; // (the very command when nothing is new: the history's maps are kept by it)
  };
  return mark(c);
}
export function exec(h: History, c: Command): Result<History> { return place(h, c); }
/** `exec`; with `back`, the command is a step that was taken out, put back as it was (`putBack`). */
function place(h: History, asked: Command, back?: Old): Result<History> {
  if (h.inserting && h.cursor < h.commands.length) return insertExec(h, asked, back);
  const r = apply(h.scene, asked);
  if (!r.ok) return r;
  const c = keptStepIds(asked, h.scene, r.value);
  const scene = h.derive(r.value);
  const order = doneOrder(h); // (the number of the new command is after every one of the list, those dropped here too: a step taken out to be made again keeps its own, `Old.done`)
  const old = back ? back.old : takenHere(h); // (the step taken out to be made again: remembered with the command that takes its place)
  const commands = [...h.commands.slice(0, h.cursor), c];
  return ok({
    derive: h.derive,
    base: h.base,
    commands,
    cursor: h.cursor + 1,
    ...(h.order || h.replaced || old || back ? ((k) => ({ ...(k.order ? { order: k.order } : {}), ...(k.replaced ? { replaced: k.replaced } : {}) }))(keptOlds(h.replaced, commands, [...order.slice(0, h.cursor), back ? back.done : doneNow(order)], [c, old])) : {}),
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
/** The commands after the cursor are thrown away, not kept to be done again: what Cancel takes back is gone (`narrow-8`, `in_3176`). */
export const dropAhead = (h: History): History => {
  if (h.cursor >= h.commands.length || h.inserting) return h;
  const commands = h.commands.slice(0, h.cursor);
  return { ...h, commands, snapshots: h.snapshots.slice(0, h.cursor + 1), taken: undefined, ...keptOlds(h.replaced, commands, doneOrder(h).slice(0, h.cursor)), failed: undefined, ...keptFailed(h.failed, commands) };
};
export const redo = (h: History): History => { if (!canRedo(h)) return h; const n = { ...h, cursor: h.cursor + 1, ...(h.cursor + 1 >= h.commands.length ? { inserting: false } : {}) }; return { ...n, scene: shown(n, h.snapshots[h.cursor + 1] ? sceneAt(h, h.cursor + 1) : h.scene) }; };

/**
 * Undo as the person means it (`in_2023`): at the end of the history the thing last done is taken off the list (and kept for redo), so the History shows it gone, not faded. That is the last command of the list,
 * or, where things were done in the middle since (`order`: a number of an earlier step changed by its pencil, a step made at the bar of the History list), the command that was done last, wherever it stands:
 * it is taken out there and the commands after it are made again without it (`in_2578`, `in_2801`: one such place was remembered, and the next command forgot it, so Ctrl+Z took the end of the list and left the
 * change standing). At an earlier step gone to from the list it is the cursor that goes back, as before: the steps after it are still to come.
 */
export const undoOff = (h: History): History => {
  if (!canUndo(h)) return h;
  if (h.cursor < h.commands.length || h.inserting) return undo(h);
  const order = doneOrder(h), i = lastDone(order), end = h.commands.length - 1;
  const was = h.replaced?.get(h.commands[i]!);
  if (was) { // a step that was opened again and made again, wherever it stands: the old one comes back in its place (`in_2578`), with the time it was done, and the commands after it are made again on it
    const mine = h.commands[i]!, tail = h.commands.slice(i + 1), failed = new Map<Command, string>();
    const commands = [...h.commands.slice(0, i), was.c, ...tail];
    const snapshots = [...h.snapshots.slice(0, i + 1), ...remake(h, sceneAt(h, i), [was.c, ...tail], failed)];
    const n: History = { ...h, commands, snapshots: thin(snapshots), taken: undefined, ...keptOlds(h.replaced, commands, [...order.slice(0, i), was.done, ...order.slice(i + 1)], [was.c, was.old]), failed: undefined, ...keptFailed(h.failed, commands.slice(0, i), failed), undone: [...(h.undone ?? []), { c: mine, scene: h.scene, swap: true, ...(i < end ? { at: i } : {}) }], ...(readBody(tail) ? { unsettled: true as const } : {}) };
    return { ...n, scene: sceneAt(n, commands.length) };
  }
  if (i < end) { // the thing last done is in the middle (a number of an earlier step): that is what Ctrl+Z takes back, the commands after it are made again without it (`in_2578`)
    const c = h.commands[i]!, tail = h.commands.slice(i + 1);
    const before = sceneAt(h, i), failed = new Map<Command, string>();
    const snapshots = [...h.snapshots.slice(0, i + 1), ...remake(h, before, tail, failed)];
    const commands = [...h.commands.slice(0, i), ...tail];
    const n: History = { ...h, commands, snapshots: thin(snapshots), cursor: commands.length, taken: undefined, ...keptOlds(h.replaced, commands, [...order.slice(0, i), ...order.slice(i + 1)]), failed: undefined, ...keptFailed(h.failed, commands.slice(0, i), failed), undone: [...(h.undone ?? []), { c, scene: h.scene, at: i }], ...(readBody(tail) ? { unsettled: true as const } : {}) };
    return { ...n, scene: sceneAt(n, commands.length) };
  }
  const c = h.commands[h.cursor - 1]!;
  const before = sceneAt(h, h.cursor - 1);
  const n: History = { ...h, commands: h.commands.slice(0, -1), snapshots: h.snapshots.slice(0, h.cursor), cursor: h.cursor - 1, taken: undefined, ...keptOlds(h.replaced, h.commands.slice(0, -1), order.slice(0, -1)), undone: [...(h.undone ?? []), { c, scene: h.scene }] };
  return { ...n, scene: shown(n, before) };
};
/** Redo: what Ctrl+Z took off is put back where it was, the last taken off first (it is then the thing last done); at an earlier step the cursor goes forward. */
export const redoOn = (h: History): History => {
  if (h.cursor < h.commands.length) return redo(h);
  const last = h.undone?.at(-1);
  if (!last) return h;
  const rest = h.undone!.slice(0, -1);
  const order = doneOrder(h);
  if (last.swap && h.commands.length) { // Ctrl+Y of a step that was opened again: the new one takes the old one's place again, where it stands, and the commands after it are made again on it
    const end = h.commands.length - 1, i = last.at !== undefined && last.at < end ? last.at : end;
    const old = h.commands[i]!, tail = h.commands.slice(i + 1), failed = new Map<Command, string>();
    const commands = [...h.commands.slice(0, i), last.c, ...tail];
    const snapshots = [...h.snapshots.slice(0, i + 1), ...(i === end ? [last.scene] : remake(h, sceneAt(h, i), [last.c, ...tail], failed))];
    const was = h.replaced?.get(old);
    const n: History = { ...h, commands, snapshots: thin(snapshots), taken: undefined, ...keptOlds(h.replaced, commands, [...order.slice(0, i), doneNow(order), ...order.slice(i + 1)], [last.c, { c: old, done: order[i]!, ...(was ? { old: was } : {}) }]), ...(i < end ? { failed: undefined, ...keptFailed(h.failed, commands.slice(0, i), failed) } : {}), undone: rest.length ? rest : undefined, ...(i < end && readBody(tail) ? { unsettled: true as const } : {}) };
    return { ...n, scene: i === end ? last.scene : sceneAt(n, commands.length) };
  }
  if (last.at !== undefined && last.at < h.commands.length) { // a change that was taken out of the middle goes back in there, and the commands after it are made again on it
    const i = last.at, tail = h.commands.slice(i), failed = new Map<Command, string>();
    const commands = [...h.commands.slice(0, i), last.c, ...tail];
    const snapshots = [...h.snapshots.slice(0, i + 1), ...remake(h, sceneAt(h, i), [last.c, ...tail], failed)];
    const n: History = { ...h, commands, snapshots: thin(snapshots), cursor: commands.length, taken: undefined, ...keptOlds(h.replaced, commands, [...order.slice(0, i), doneNow(order), ...order.slice(i)]), failed: undefined, ...keptFailed(h.failed, commands.slice(0, i), failed), undone: rest.length ? rest : undefined, ...(readBody(tail) ? { unsettled: true as const } : {}) };
    return { ...n, scene: sceneAt(n, commands.length) };
  }
  const n: History = { ...h, commands: [...h.commands, last.c], snapshots: thin([...h.snapshots.slice(0, h.cursor + 1), last.scene]), cursor: h.cursor + 1, taken: undefined, ...keptOlds(h.replaced, [...h.commands, last.c], [...order, doneNow(order)]), undone: rest.length ? rest : undefined };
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
  return drain(replaySteps(base, commands, cursor, derive, every));
}
/** Run a stepped piece of work to its end in one go. */
export function drain<T>(g: Generator<void, T>): T { for (;;) { const r = g.next(); if (r.done) return r.value; } }
/** `replay` a command at a time: it pauses (`yield`) between commands, never after the last, so the page can draw and answer the person while a big project is read (`in_3097`). */
export function* replaySteps(base: Scene, commands: readonly Command[], cursor = commands.length, derive?: (s: Scene) => Scene, every = REPLAY_STEP, saved?: ReadonlySet<number>): Generator<void, Result<History>> {
  if (!derive || commands.length <= every || !commands.every(adding)) return yield* replayEachSteps(base, commands, cursor, derive, saved);
  const d = derive;
  const first = newHistory(base, d);
  let scene = first.scene;
  const n = commands.length;
  const snapshots: Scene[] = [scene];
  for (let i = 0; i < n; i++) {
    const r = apply(scene, commands[i]!);
    if (!r.ok) return yield* replayEachSteps(base, commands, cursor, derive, saved);
    const whole = i >= n - KEEP_WHOLE - 1, derived = whole || (i + 1) % every === 0;
    scene = derived ? d(r.value) : r.value;
    snapshots.push(whole ? scene : derived ? lean(scene) : { ...scene, lean: true }); // (a scene not derived has no body parts to take out)
    if (i + 1 < n) yield;
  }
  let cur: History = { derive: d, base, commands: [...commands], cursor: n, scene, snapshots: thin(snapshots) };
  while (cur.cursor > cursor) cur = undo(cur);
  return ok(cur);
}
/** Every command made and the scene derived after each: what a history does as it is worked, and what `replay` falls back to. */
export function replayEachStep(base: Scene, commands: readonly Command[], cursor = commands.length, derive?: (s: Scene) => Scene): Result<History> {
  return drain(replayEachSteps(base, commands, cursor, derive));
}
/*
 * A command of a saved list that does not apply is one of two things: a command a change at an earlier step left in the list, marked as failed (`remake`, `in_2006`), or the mark of a damaged file. The file says
 * which failed (`saved`, their places in the list: `ProjectFile.failed`), and those are kept whatever they are refused with. A file saved before it said so is judged by the words of the refusal (`keptByWords`).
 * Either way a command whose step is not a whole one is no command a session made (`wholeSteps`).
 */
/** The refusals, other than for a name that is gone, that come of what the history holds and not of what the command says: a change put in at an earlier step can bring any of them about. */
const KEPT_WORDS: readonly RegExp[] = [
  /^there is nothing to repeat$/,
  /is already repeated by another repeat or is a copy/,
  / is already in a group$/,
  / is a reference and cannot /,
  / is not a (?:cross section plane|spline|circle|plane|drawn part|drawn line, arc or circle)$/,
  /^a step in History is made from this figure/,
  /^that would take away /,
  /^there is no drawing/,
  /^these two joints are linked already|^both ends of a link must be /,
  /^body \S+ (?:has no pivot|is not glued|does not exist)$/,
  /^the plane to project onto does not exist$/,
  /^a constraint or a dimension is to this projection|^a line of the drawing starts from a corner of this projection/,
  /^Text: (?:the step |\d+ steps |a constraint |a line |a letter's |the plane )/,
];
/** Commands refused for many reasons, all of them of what the history holds but those in `GIVEN_WRONG`: a parameter and what follows it, and a stretch. */
const OF_THE_HISTORY: ReadonlySet<Command["type"]> = new Set<Command["type"]>(["setParameter", "removeParameter", "linkParam", "linkRelation", "stretch"]);
/**
 * A formula that could not be made whatever the history holds: a mistake in it, one that uses no name and has no value (or is no size for a dimension), or a parameter that uses itself. No session kept such a
 * command, though the commands it is in can be refused for what the history holds too.
 */
const wrongFormula = (c: Command): boolean => {
  if (c.type === "batch") return c.commands.some(wrongFormula);
  if ((c.type !== "setParameter" && c.type !== "linkParam" && c.type !== "linkRelation") || c.expr === null) return false;
  const uses = usesOf(c.expr);
  if (typeof parseExpr(c.expr) === "string" || (c.type === "setParameter" && uses.includes(c.name))) return true;
  if (uses.length) return false; // (what a name stands for is the history's)
  const v = evaluate(c.expr, {});
  return typeof v === "string" || (c.type === "linkRelation" && v <= 0);
};
/** Whether every step a command puts in has all of a step: the History names the row of a failed one from it. */
const wholeSteps = (c: Command): boolean => {
  if (c.type === "batch") return c.commands.every(wholeSteps);
  if (c.type !== "addStep") return true;
  const st = c.step as Partial<Scene["steps"][number]> | undefined;
  return typeof st?.id === "string" && typeof st.type === "string" && Array.isArray(st.parts) && st.parts.every((r) => typeof r === "string") && typeof st.params === "object" && st.params !== null;
};
/** Refusals that are never read as a failed command in a file that does not say so: what is given is wrong in itself, or a thing is made twice. */
const GIVEN_WRONG = /cannot be a parameter's name|^a scale must be more than nothing$| already exists$|is made already$/;
const typesOf = (c: Command): Command["type"][] => (c.type === "batch" ? c.commands.flatMap(typesOf) : [c.type]);
/** The highest number in the names a text holds (`d/e_001.p0`, `s_002`), or 0. */
const highest = (text: string): number => [...text.matchAll(/_(\d+)/g)].reduce((n, m) => Math.max(n, Number(m[1])), 0);
/** The names of what a command works on, where its refusal may not say them ("there is nothing to repeat"). */
const worksOn = (c: Command): string => JSON.stringify(["parts" in c ? c.parts : null, "plane" in c ? c.plane : null]);
/**
 * Whether the words a command is refused with are those of one left failed by a change at an earlier step. `made` is the highest number the history has given a name (those of the commands that failed
 * before this one too): a name beyond it was never made, and the file is damaged.
 */
function keptByWords(why: string, c: Command, made: number): boolean {
  if (/^parameter \S+ does not exist$/.test(why)) return true; // (a parameter's name has no number to check)
  const gone = /_(\d+)[^\s,]*(?:, which)? does not exist/.exec(why);
  if (gone) return Number(gone[1]) <= made;
  if (GIVEN_WRONG.test(why) || wrongFormula(c) || !(KEPT_WORDS.some((w) => w.test(why)) || typesOf(c).some((t) => OF_THE_HISTORY.has(t)))) return false;
  return highest(`${why} ${worksOn(c)}`) <= made;
}
function* replayEachSteps(base: Scene, commands: readonly Command[], cursor: number, derive?: (s: Scene) => Scene, saved?: ReadonlySet<number>): Generator<void, Result<History>> {
  let h = newHistory(base, derive);
  let failedMade = 0; // (the highest number named by a command that failed: it did not move the scene's counter, and a later one may name what it would have made)
  for (const [i, c] of commands.entries()) {
    const r = exec(h, c);
    if (r.ok) h = r.value;
    else if (r.error !== UNKNOWN_COMMAND && wholeSteps(c) && (saved?.has(i) || keptByWords(r.error, c, Math.max(h.scene.counter, failedMade)))) {
      h = { ...h, commands: [...h.commands, c], cursor: h.cursor + 1, snapshots: thin([...h.snapshots, h.scene]), failed: new Map([...(h.failed ?? []), [c, r.error]]) }; // (it does nothing, as in the session that saved it)
      failedMade = Math.max(failedMade, highest(JSON.stringify(c)));
    } else return r;
    if (i + 1 < commands.length) yield;
  }
  let cur = h;
  while (cur.cursor > cursor) cur = undo(cur);
  return ok(cur);
}
