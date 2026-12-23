// A project made again against the kernel's answers (`in_2100`). Opening a file makes its commands again one after another, and each step is worked out with the body the kernel made for the steps before it (a relation to an
// edge of the body, a sketch on a face, a line made of its edges): a page whose kernel is on a thread of its own had no answer by then, so such a step found no body, was left unsolved, and what came after it carried that on (the
// same file made another model than the one saved, `docs/roadmap.md`). Here the kernel answers at once, as in a test, so the replay is what it always was meant to be. Used by the kernel's thread (`kernel-worker.ts`); the kernel
// comes in, so that it is the same code in a test.
import type { Kernel, ReplayAnswer } from "./compiler/kernel/adapter.ts";
import { compile } from "./compiler/compile.ts";
import { fromText } from "./operation/file.ts";
import { lean } from "./operation/history.ts";

export function replayText(kernel: Kernel, text: string): ReplayAnswer {
  const h = fromText(text, (s) => compile(s, kernel).scene);
  if (!h.ok) return { ok: false, error: h.error, file: true };
  const failed = h.value.commands.flatMap((c, i): [number, string][] => { const why = h.value.failed?.get(c); return why === undefined ? [] : [[i, why]]; }); // (by their places: the page reads its own copy of the commands)
  return { ok: true, snapshots: h.value.snapshots.map(lean), ...(failed.length ? { failed } : {}) }; // (what is sent back is plain: no body parts, which the page's own kernel makes again for the scene it shows)
}
