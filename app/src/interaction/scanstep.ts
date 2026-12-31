// A scan put into the model as a mesh step that keeps the scan (`dec_scan_reopen`): a new step, or the step it was opened from, replaced.
import { importAny, IMPORT_DEFAULTS } from "./importfile.ts";
import { run, scene as sceneOf, type Session } from "./session.ts";

/** What is kept of a scan: the mesh it made as STL, the name its step is to have, and the scan itself as text (`compiler/scansaved.ts`). */
export interface Scanned { stl: Uint8Array; label: string; scan: string }

/** `session` with the scan in it; `stepId` is the step the scan was opened from, if it was. `sculpted`: later steps may still show the old shape.
 *  Null: the model did not take it (nothing is changed, so the scan can stay open). */
export async function putScan(session: Session, stepId: string | null, { stl, label, scan }: Scanned): Promise<{ session: Session; replaced: boolean; sculpted: boolean } | null> {
  const made = await importAny(session, "scan.stl", stl, { ...IMPORT_DEFAULTS, units: "mm", place: "file", repair: false, as: "mesh" });
  const step = made.ok ? sceneOf(made.session).steps.at(-1) : undefined;
  if (!made.ok || !step) return null;
  const steps = sceneOf(session).steps, at = steps.findIndex((s) => s.id === stepId), old = steps[at];
  if (!old) {
    const done = run(session, { type: "addStep", step: { ...step, params: { ...step.params, label, scan } } });
    return done.history === session.history ? null : { session: done, replaced: false, sculpted: false };
  }
  // (the mesh and the scan are replaced; what was set for the step since, its name and its place, stays. What belonged to the old mesh alone goes)
  const { data: _d, orig: _o, restore: _r, off: _f, strict: _s, scan: _c, ...stays } = old.params;
  const done = run(session, { type: "setStepParams", id: old.id, replace: true, params: { ...step.params, ...stays, scan } }, { watchAll: true });
  if (done.history === session.history) return null;
  return { session: done, replaced: true, sculpted: steps.slice(at + 1).some((s) => s.type === "sculpt" || s.type === "carve" || s.type === "cage" || s.type === "deform") };
}
