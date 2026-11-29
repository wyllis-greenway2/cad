// scaffolding (not a test): what must stay true of the model after any run of user actions; the fuzz calls `check` on what the page holds. Violations that were there at the start (a file's known flagged steps) are not reported again.
import { initKernel } from "../../src/engine/kernel/kernel.ts";
import { Engine } from "../../src/engine/engine.ts";
import { kinds, type Step } from "../../src/engine/steps/steps.ts";

await initKernel();
export interface Snap { id: string; kind: string; status: { kind: string }; fingerprint: string; output: string; bodies: { volume: number }[] }
const makesBody = (s: { kind: string }) => kinds[s.kind]?.outputs === "body";
const vol = (s?: Snap) => (s?.bodies ?? []).reduce((a, b) => a + b.volume, 0);

/** the broken invariants, in words; `deep`: also build the recipe again here and compare it with the page's (slower) */
export function check(steps: readonly Step[], snap: readonly Snap[], current: string | null, deep: boolean): string[] {
  const out: string[] = [], by = new Map(snap.map((s) => [s.id, s]));
  if (snap.length !== steps.length || snap.some((s, i) => s.id !== steps[i]!.id)) out.push("I0 the picture is not of the recipe (steps differ)");
  // I1: no step takes a body that a newer step has replaced
  steps.forEach((s, i) => {
    for (const x of s.inputs) {
      const xs = steps.find((q) => q.id === x);
      if (!xs || !makesBody(xs)) continue;
      const newer = steps.slice(0, i).find((y) => makesBody(y) && y.id !== s.id && y.inputs.includes(x) && !s.inputs.includes(y.id));
      if (newer) out.push(`I1 ${s.id} takes ${x}, which ${newer.id} replaced`);
    }
  });
  // I2: the current body is the last step with a body that is not orphaned
  const want = [...snap].reverse().find((s) => s.output === "body" && s.status.kind !== "orphaned")?.id ?? null;
  if (want !== current) out.push(`I2 the current body is ${current}, the last step with a body is ${want}`);
  for (const s of snap) {
    const st = steps.find((q) => q.id === s.id)!;
    // I3: a move or a turn keeps the volume
    if ((s.kind === "move" || s.kind === "turn") && s.status.kind === "ok") {
      const a = vol(by.get(st.inputs[0]!)), b = vol(s);
      if (Math.abs(a - b) > 1e-6 * Math.max(1, a)) out.push(`I3 ${s.id} changed the volume ${a} to ${b}`);
    }
    // I4: a step that is ok and makes a body has a body of some volume
    if (s.status.kind === "ok" && s.output === "body" && !(vol(s) > 0)) out.push(`I4 ${s.id} is ok with no volume (${vol(s)})`);
  }
  // I5: the same recipe gives the same result, here and in the page
  if (deep) {
    const e = new Engine([...steps] as Step[]);
    e.build();
    for (const s of snap) {
      if (s.status.kind === "flagged" && e.result(s.id).status.kind === "ok") continue; // a step the page held back (time limit) can differ
      if (e.result(s.id).fingerprint !== s.fingerprint) out.push(`I5 ${s.id} differs between the page and a fresh build`);
    }
  }
  return out;
}
