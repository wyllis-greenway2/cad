// A cut that breaks through stays through (`dec_feature_through_cut`, `in_2703`, `in_2704`): the mark a step carries for it, beside its depth, and how the mark is asked for and answered.
// The mark is the step's number `through`. The kernel is the one that knows whether a cut came out of the far side of what it cut, so a cut that is made or whose depth is changed is marked "to be judged";
// the kernel's answer is then written into the very command that asked (`interaction/session.ts`), so the file holds the answer and replays to the same model. A step with no `through` is an ordinary cut:
// every file from before this reads as it did. Pure: no kernel, no browser.
import type { Scene, Step } from "./scene.ts";
import type { Command } from "./commands.ts";

/** The bits of a step's `through`: it is kept through the way its depth points, the other way (a cut that goes both ways, `dec_cut_tools`), and each of the two is still to be judged by the kernel. */
export const THROUGH = { fwd: 1, back: 2, askFwd: 4, askBack: 8 } as const;
const KEPT = THROUGH.fwd | THROUGH.back, ASKED = THROUGH.askFwd | THROUGH.askBack;
/**
 * What a way that is kept through came out of when the kernel judged it (`in_2801`), in the same number above those bits, eight bits a way: twice the count of the portions of the body, one after another
 * along the cut, that it came out of (`n`: both walls of a tube are 2), and one more when nothing of the body lay further along (`far`: it left the body's far side). Nothing there (0): a mark from before
 * this, which the kernel works out again from the cut's depth on every recompute, as it did.
 */
const WALLS = { fwd: 4, back: 12, field: 0xff, most: 0x7f } as const;
const WALLS_FWD = WALLS.field << WALLS.fwd, WALLS_BACK = WALLS.field << WALLS.back;
/** What one way of a kept cut came out of: `n` portions of the body along the cut, and `far`, nothing of the body lay beyond them. */
export interface ThroughWalls { n: number; far: boolean }
export type WallsByWay = { fwd?: ThroughWalls; back?: ThroughWalls };
const wallsAt = (mark: number, shift: number): ThroughWalls | null => { const f = (mark >> shift) & WALLS.field; return f >> 1 ? { n: f >> 1, far: (f & 1) === 1 } : null; };
const wallsField = (w: ThroughWalls | undefined, shift: number): number => { const n = w ? Math.floor(Number(w.n)) : 0; return n >= 1 ? ((Math.min(n, WALLS.most) << 1) | (w!.far ? 1 : 0)) << shift : 0; };
/** The step's whole mark: the bits and, for the ways that are kept, what each came out of. */
const throughMark = (st: Pick<Step, "params">): number => { const n = Number(st.params.through ?? 0); return Number.isFinite(n) && n > 0 ? Math.floor(n) & (KEPT | ASKED | WALLS_FWD | WALLS_BACK) : 0; };
/** A mark with only what belongs to it: a way that is not kept, or is still to be judged, says nothing of what it came out of. */
const tidy = (mark: number): number => (mark & (KEPT | ASKED)) | (mark & THROUGH.fwd && !(mark & THROUGH.askFwd) ? mark & WALLS_FWD : 0) | (mark & THROUGH.back && !(mark & THROUGH.askBack) ? mark & WALLS_BACK : 0);
/** The kernel's answer as one number: the ways the cut is through (`bits`) and what each came out of. */
export const withWalls = (bits: number, walls: WallsByWay | undefined): number => tidy((bits & KEPT) | wallsField(walls?.fwd, WALLS.fwd) | wallsField(walls?.back, WALLS.back));

/** The step's mark as a whole number of those bits (none: 0). */
export const throughBits = (st: Pick<Step, "params">): number => { const n = Number(st.params.through ?? 0); return Number.isFinite(n) && n > 0 ? Math.floor(n) & (KEPT | ASKED) : 0; };
const isBoth = (p: Step["params"]): boolean => Number(p.both ?? 0) === 1;

/**
 * Can this step be a cut that stays through: an extrusion that says it cuts (`mode` "cut"; one that has not said yet is asked when it does, `session.ts`), straight, not a gear's own; or a flat face of
 * the body pushed in. A slanted extrusion, a face moved with its neighbours carried on ("extend") and a round face are not: they are made as they always were.
 */
export function canStayThrough(st: Pick<Step, "type" | "params">): boolean {
  const p = st.params;
  if (st.type === "extrude") return p.mode === "cut" && p.slash === undefined /* (a slash is as long as it needs to be: nothing to judge, `dec_slash`) */ && p.gear === undefined && p.slantx === undefined && p.slanty === undefined && !p.preview;
  if (st.type === "pushPull") return p.cax === undefined && !p.extend && Number(p.depth ?? 0) < 0;
  return false;
}

/** The ways the step's cut is kept through as it stands: the way its depth points (`fwd`) and the other way (`back`, only for a cut that goes both ways). Nothing while a way is still to be judged. */
export function keptThrough(st: Pick<Step, "type" | "params">): { fwd: boolean; back: boolean } {
  if (!canStayThrough(st)) return { fwd: false, back: false };
  const b = throughBits(st), both = st.type === "extrude" && isBoth(st.params);
  return { fwd: !!(b & THROUGH.fwd) && !(b & THROUGH.askFwd), back: both && !!(b & THROUGH.back) && !(b & THROUGH.askBack) };
}

/** What the kernel is told for the step: for each way, 1 (kept through) or 2 (to be judged), or null when there is nothing to tell (an ordinary cut). */
export function throughAsk(st: Pick<Step, "type" | "params">): { fwd?: 1 | 2; back?: 1 | 2 } | null {
  if (!canStayThrough(st)) return null;
  const b = throughBits(st);
  if (!b) return null;
  const way = (kept: number, ask: number): 1 | 2 | 0 => (b & ask ? 2 : b & kept ? 1 : 0);
  const fwd = way(THROUGH.fwd, THROUGH.askFwd), back = st.type === "extrude" && isBoth(st.params) ? way(THROUGH.back, THROUGH.askBack) : 0;
  return fwd || back ? { ...(fwd ? { fwd } : {}), ...(back ? { back } : {}) } : null;
}

/** What the kernel is told beside `throughAsk`: for each way that is kept through, what it came out of when it was judged. Null when the mark says nothing of it (a mark from before `in_2801`). */
export function throughWalls(st: Pick<Step, "type" | "params">): WallsByWay | null {
  const ask = throughAsk(st);
  if (!ask) return null;
  const m = throughMark(st);
  const fwd = ask.fwd === 1 ? wallsAt(m, WALLS.fwd) : null, back = ask.back === 1 ? wallsAt(m, WALLS.back) : null;
  return fwd || back ? { ...(fwd ? { fwd } : {}), ...(back ? { back } : {}) } : null;
}

/** The mark of a step whose cut is to be judged afresh, every way it goes. */
export const askAll = (p: Step["params"], type: Step["type"]): number => THROUGH.askFwd | (type === "extrude" && isBoth(p) ? THROUGH.askBack : 0);

/**
 * A command as the person made it, with the cuts it makes or changes marked to be judged (`dec_feature_through_cut`). Only what is done by hand goes through here (`session.run`): a file that is opened is
 * replayed as it was written.
 * - a step that is added and can stay through asks, every way it goes; whatever mark it came with (a step copied from another) is not taken over;
 * - a depth that is changed asks again: a depth typed or dragged shorter than the body is then an ordinary cut of that depth, one that still comes out stays through. The same depth given again (a step
 *   opened and closed) changes nothing and asks nothing, so the mark stays;
 * - a cut turned to go both ways asks about the new way only, and one turned back to one way forgets the other;
 * - a step that stops being a cut loses its mark.
 */
export function askThrough(scene: Scene, c: Command): Command {
  if (c.type === "batch") {
    let changed = false;
    const commands = c.commands.map((x) => { const y = askThrough(scene, x); if (y !== x) changed = true; return y; });
    return changed ? { ...c, commands } : c;
  }
  if (c.type === "addStep") {
    const st = c.step;
    if (st.type !== "extrude" && st.type !== "pushPull") return c;
    const { through: had, ...rest } = st.params;
    const ask = canStayThrough(st) ? askAll(st.params, st.type) : 0;
    if (!ask) return had === undefined ? c : { ...c, step: { ...st, params: rest } };
    return had === ask ? c : { ...c, step: { ...st, params: { ...rest, through: ask } } };
  }
  if (c.type === "setStepParams") {
    if (c.params.through !== undefined) return c; // (said outright: the kernel's own answer being written in)
    const st = scene.steps.find((x) => x.id === c.id);
    if (!st || (st.type !== "extrude" && st.type !== "pushPull")) return c;
    const next = c.replace ? { ...c.params } : { ...st.params, ...c.params };
    const old = throughMark(st), hadKey = st.params.through !== undefined;
    const set = (through: number): Command => (through === old && !c.replace ? c : !through && !hadKey ? c : { ...c, params: { ...c.params, through } });
    if (!canStayThrough({ type: st.type, params: next })) return old || (c.replace && hadKey) ? { ...c, params: { ...c.params, through: 0 } } : c;
    const num = (v: unknown): number => Number(v ?? 0);
    const depthChanged = ("depth" in c.params && num(c.params.depth) !== num(st.params.depth)) || (c.replace ? String(next.alsoDepth ?? "") !== String(st.params.alsoDepth ?? "") : "alsoDepth" in c.params && String(c.params.alsoDepth) !== String(st.params.alsoDepth ?? ""));
    const becameCut = !canStayThrough(st); // (it was not a cut that can stay through, and now it is)
    if (depthChanged || becameCut) return set(askAll(next, st.type));
    if (st.type === "extrude" && isBoth(next) !== isBoth(st.params)) return set(isBoth(next) ? (old & (THROUGH.fwd | THROUGH.askFwd | WALLS_FWD)) | THROUGH.askBack : old & (THROUGH.fwd | THROUGH.askFwd | WALLS_FWD));
    return c.replace && hadKey ? { ...c, params: { ...c.params, through: old } } : c; // (all the step's numbers given again: the mark is one of them)
  }
  return c;
}

/** Does the command set the mark of this step (add the step with one, or change its numbers with one)? `asking`: only a mark that is still to be judged. */
export function setsThrough(c: Command, id: string, asking = false): boolean {
  if (c.type === "batch") return c.commands.some((x) => setsThrough(x, id, asking));
  const of = (p: Step["params"]): boolean => p.through !== undefined && (!asking || (throughBits({ params: p }) & ASKED) !== 0);
  if (c.type === "addStep") return c.step.id === id && of(c.step.params);
  if (c.type === "setStepParams") return c.id === id && of(c.params);
  return false;
}

/** The kernel's answer (the ways the cut is through: bits `fwd` and `back`, and what each came out of, `withWalls`) as the step's mark. */
const answered = (answer: number): number => tidy(answer & ~ASKED);

/**
 * The command with the kernel's answer for the step written where it asked. A step that is added and is not through has no mark at all (so a step that never was a through cut reads as steps always did);
 * a change of a step's numbers says 0, which is the same.
 */
export function answerThrough(c: Command, id: string, answer: number): Command {
  if (c.type === "batch") return { ...c, commands: c.commands.map((x) => (setsThrough(x, id, true) ? answerThrough(x, id, answer) : x)) };
  if (c.type === "addStep" && c.step.id === id) {
    const { through: _t, ...rest } = c.step.params;
    return { ...c, step: { ...c.step, params: answered(answer) ? { ...rest, through: answered(answer) } : rest } };
  }
  if (c.type === "setStepParams" && c.id === id) return { ...c, params: { ...c.params, through: answered(answer) } };
  return c;
}

/** The scene with the answer in the step, as replaying the answered command leaves it (`drop`: the command adds the step, so a step that is not through has no mark). The same scene when the step is not asking. */
export function answeredScene(scene: Scene, id: string, answer: number, drop: boolean): Scene {
  const st = scene.steps.find((x) => x.id === id);
  if (!st || !(throughBits(st) & ASKED)) return scene;
  const { through: _t, ...rest } = st.params;
  const params = answered(answer) || !drop ? { ...rest, through: answered(answer) } : rest;
  return { ...scene, steps: scene.steps.map((x) => (x === st ? { ...x, params } : x)) };
}

/** The steps of the scene whose cut is still to be judged. */
export const askingSteps = (scene: Scene): string[] => scene.steps.filter((st) => (throughBits(st) & ASKED) !== 0).map((st) => st.id);

/** Does the command that asked add the step (so its answer, when it is "not through", leaves no mark)? */
export function addsStep(c: Command, id: string): boolean {
  if (c.type === "batch") { const last = [...c.commands].reverse().find((x) => setsThrough(x, id, true)); return !!last && addsStep(last, id); }
  return c.type === "addStep" && c.step.id === id;
}
