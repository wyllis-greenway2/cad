// The result of opening a project, kept so that the model can be shown at once when it is opened again (`design_saved_shapes_2026-12-23.md`, stage 1). What is kept is what the replay ended at: the outcome of the
// scene at the cursor (the solved scene with its parts, and the kernel's answer for it). It is only ever drawn. It is never given to the kernel, never put into the session, and so never edited, exported or
// saved: the project is replayed as it always was, and that replay's result is what the session goes on with. When the replayed result is in, the two are compared; a difference drops the kept one.
import type { CompileOutcome } from "./engine.ts";
import type { Session } from "./session.ts";
import { initialClick } from "./selection.ts";
import { pack, unpack, firstDifference } from "../shared/packing.ts";

/**
 * What a kept result is found by: everything that can steer it. The project's base, commands, cursor and order as the text has them (the view, the pictures and the other things written beside the model are not
 * part of it), and `context`: the stamp of the app's code, the kernel's WebAssembly and the packages, the browser, and the settings. Null for a text that is not a project.
 */
export async function keyOf(text: string, context: string): Promise<string | null> {
  try {
    const f = JSON.parse(text) as Record<string, unknown>;
    if (f.format !== "cad-project" || !Array.isArray(f.commands)) return null;
    const bytes = new TextEncoder().encode(JSON.stringify([context, f.version, f.linkMark, f.base, f.commands, f.cursor, f.order]));
    return [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as unknown as ArrayBuffer))].map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch { return null; }
}

/**
 * The outcome without what says only how long it took, what was made again and where it came from; and without what the solver was handed (`solve.scene`: the scene before it, with whatever body it had then, and
 * the moves made from it), which is how the page got there and not the model.
 */
function modelOf(outcome: CompileOutcome): CompileOutcome {
  const o = { ...outcome, solve: { ...outcome.solve, scene: outcome.scene, moves: [] } };
  if (!o.kernel) return o;
  const { totalMs: _t, perf: _p, trip: _r, describe: _d, fromCache: _c, stale: _s, ops, ...kernel } = o.kernel;
  return { ...o, kernel: { ...kernel, totalMs: 0, ops: ops.map(({ ms: _m, cached: _k, checkMs: _v, markMs: _w, stages: _g, ...op }) => ({ ...op, ms: 0 })) } };
}

/** The answer in hand is not of the model: the job was cancelled or could not be done, or a step was refused for want of memory. It is neither kept nor compared. */
export const gaveUp = (o: CompileOutcome): boolean => !!o.kernel?.gaveUp || Object.values(o.errors).some((e) => /too big for the kernel's memory/.test(e)) || !!o.kernel?.ops.some((x) => /too big for the kernel's memory/.test(x.error ?? ""));

/** Whether an outcome may be kept: the kernel's own whole answer, neither waited for nor itself kept from before. */
export const settledOutcome = (o: CompileOutcome): boolean => !!o.kernel?.mesh && !o.kernel.stale && !o.kernel.fromCache && !gaveUp(o);

/** The bytes that are kept: the outcome and the keys it may be found by. */
export async function sealOutcome(keys: readonly string[], o: CompileOutcome): Promise<Uint8Array> {
  const model = modelOf(o);
  return pack({ keys: [...keys], outcome: { ...model, solve: { ...model.solve, scene: undefined } } });
}

/** The kept outcome, or null: damaged bytes, another key, or not what it should be. */
export async function readOutcome(key: string, bytes: Uint8Array): Promise<CompileOutcome | null> {
  try {
    const kept = (await unpack(bytes)) as { keys?: string[]; outcome?: CompileOutcome };
    const o = kept.outcome, k = o?.kernel;
    if (!kept.keys?.includes(key) || !o?.scene?.parts || !o.solve || !o.errors || !k?.mesh || !Array.isArray(k.ops)) return null;
    const { vertices, normals, triangles } = k.mesh;
    if (!(vertices instanceof Float32Array && normals instanceof Float32Array && triangles instanceof Uint32Array)) return null;
    return { ...o, solve: { ...o.solve, scene: o.scene } };
  } catch { return null; }
}

/** Where a kept outcome and the replayed one first differ, or null. */
export const differenceFrom = (kept: CompileOutcome, replayed: CompileOutcome): string | null => firstDifference(modelOf(kept), modelOf(replayed));

/** A session to draw a kept outcome with: the scene and the answer, no history. Nothing is compiled and no kernel is asked. It is for `frameOf` alone and is never the page's session. */
export function sessionToDraw(o: CompileOutcome): Session {
  const history = { base: o.scene, commands: [], cursor: 0, scene: o.scene, snapshots: [o.scene], derive: (s: CompileOutcome["scene"]) => s };
  return { history, click: initialClick(), hover: undefined, outcome: o, message: null, outcomeOf: () => o, lagging: true, conflict: null };
}

/** For whoever looks into it: the console's words. */
export function sayToConsole(what: "differs" | "notKept", why: unknown): void {
  const said = why instanceof Error ? why.message : String(why);
  console.warn(what === "differs" ? `kept open: differs from the replay (${said}), dropped` : `kept open: not kept (${said})`); // i18n:ok the console
}
