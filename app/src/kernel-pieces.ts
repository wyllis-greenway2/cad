// A model of many parts apart made in pieces, nearest the eye first, with the answer so far sent as it goes (`dec_progressive_open`, `in_1002`). Used by the kernel's thread (`kernel-worker.ts`); the kernel, the way to send an answer and the way to tell it
// has been asked to stop come in, so that it is the same code in a test.
import type { Kernel, KernelGraph, KernelResult, Vec } from "./compiler/kernel/adapter.ts";
import { planPieces } from "./compiler/kernel/pieces.ts";
import { mergeAnswers } from "./compiler/kernel/merge.ts";

export interface PieceHooks {
  /** the answer of the parts made so far (a copy that is the receiver's to keep) */
  partial(result: KernelResult): void;
  /** whether the page has asked for this to stop (a newer question is waiting) */
  stopped(): boolean;
  /** let the messages in (a stop may be there) */
  yieldNow(): Promise<void>;
  now(): number;
}
/** How soon after the last answer so far the next is sent: a share of the time spent, and not less than this (ms). */
const EVERY_MS = 200, EVERY_SHARE = 0.2;

/** The whole answer of a graph made in pieces, or `null` if it is not of the kind (it is then made whole by the caller), or `"stopped"` when asked to stop. */
export async function evaluateInPieces(kernel: Pick<Kernel, "evaluate">, graph: KernelGraph, eye: Vec | undefined, hooks: PieceHooks): Promise<KernelResult | null | "stopped"> {
  const plan = planPieces(graph, eye);
  if (!plan) return null;
  const t0 = hooks.now();
  const answers: KernelResult[] = [];
  let sentAt = t0;
  for (const [i, piece] of plan.pieces.entries()) {
    if (hooks.stopped()) return "stopped";
    const { sheets: _sheets, ...uncut } = piece.graph; // (the pieces' cut faces are not carried into the joined answer, `merge.ts`, and the page cuts the mesh: they are not made only to be dropped, `dec_speed_audit_fixes`)
    answers.push(kernel.evaluate(uncut));
    const now = hooks.now();
    if (i + 1 < plan.pieces.length && (i === 0 || now - sentAt >= Math.max(EVERY_MS, (now - t0) * EVERY_SHARE))) { // (the first part at once, then every so often)
      hooks.partial({ ...mergeAnswers(answers), partial: { done: i + 1, total: plan.pieces.length } });
      sentAt = hooks.now();
      await hooks.yieldNow();
    }
  }
  return { ...mergeAnswers(answers), totalMs: hooks.now() - t0 };
}

/** The steps that make a body of their own out of much work: a file read, a body pulled, turned, lofted or swept as a new one. */
const makesBody = (o: KernelGraph["ops"][number]): boolean => o.type === "import" || o.type === "importMesh" || o.mode === "new";
/** More than this many and the answers so far are not asked for: each is the model up to there. */
const MOST_STEPS = 64;
/** The places of the steps up to which `evaluateByBody` works the model out; none when it is not made that way. */
export const marksOf = (graph: KernelGraph): number[] => {
  const marks = graph.projections?.length ? [] : graph.ops.flatMap((o, i) => (makesBody(o) && i + 1 < graph.ops.length ? [i] : []));
  return marks.length > MOST_STEPS ? [] : marks;
};
/**
 * A model that is not of the pieces' kind but has several bodies that each take work (a few imported parts, `in_3106`): the model is worked out up to each such step in turn and what there is by then is sent, then the whole. The kernel keeps
 * each step it has made, so nothing is made twice. `null` when there is nothing to show on the way (the caller then makes it whole).
 */
export async function evaluateByBody(kernel: Pick<Kernel, "evaluate">, graph: KernelGraph, hooks: PieceHooks): Promise<KernelResult | null | "stopped"> {
  const marks = marksOf(graph);
  if (!marks.length) return null;
  const t0 = hooks.now();
  let sentAt = -Infinity;
  for (const [n, i] of marks.entries()) {
    if (hooks.stopped()) return "stopped";
    const sofar = kernel.evaluate({ ...graph, ops: graph.ops.slice(0, i + 1) });
    const now = hooks.now();
    // (a model that is quick is not sent on the way: it is there at once)
    if (now - t0 >= EVERY_MS && now - sentAt >= EVERY_MS) {
      hooks.partial({ ...sofar, partial: { done: n + 1, total: marks.length + (makesBody(graph.ops.at(-1)!) ? 1 : 0) } });
      sentAt = hooks.now();
      await hooks.yieldNow();
    }
  }
  return kernel.evaluate(graph);
}
