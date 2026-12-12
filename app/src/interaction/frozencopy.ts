// A copy of a body that stands alone (`in_2685`, `q_copies_linked_or_independent`): the exact shape of the body as it is now is read from the kernel as BREP text and kept in a step of its own, like an imported body, so
// nothing the original does later (a change of its steps, its deletion) reaches the copy, and every hole and round it has is in it. It has no steps behind it: it is pushed, pulled, cut, filleted, moved and mated like any body.
import type { Kernel } from "./engine.ts";
import type { Session } from "./session.ts";
import { run, scene as sceneOf } from "./session.ts";
import { exportFile } from "./exportfile.ts";
import { nextId } from "../operation/scene.ts";
import { pack } from "./enginefiles.ts";
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";

const MAX_BYTES = 100e6;
export type FrozenOutcome = { ok: true; session: Session; fresh: Ref[] } | { ok: false; error: string };

/** A copy of the bodies `ids` (as the model stands now) moved by `shift`, as a step of its own. */
export async function frozenCopy(s: Session, kernel: Kernel, ids: string[], shift: Vec3, name: string): Promise<FrozenOutcome> {
  const made = await exportFile(s, kernel, "brep", ids, "copy.brep");
  if (!made.ok) return { ok: false, error: made.error };
  const text = new TextDecoder().decode(made.bytes);
  if (text.length > MAX_BYTES) return { ok: false, error: "this body is too large to copy as a body of its own" };
  const scene = sceneOf(s);
  const before = new Set(Object.keys(scene.parts));
  const params: Record<string, string | number> = { data: pack(text), name, format: "brep" };
  if (shift[0] !== 0) params.sx = shift[0];
  if (shift[1] !== 0) params.sy = shift[1];
  if (shift[2] !== 0) params.sz = shift[2];
  const done = run(s, { type: "addStep", step: { id: nextId(scene, "s"), type: "import", parts: [], params } });
  if (sceneOf(done).steps.length === scene.steps.length) return { ok: false, error: done.message ?? "the copy could not be made" };
  const fresh = Object.values(sceneOf(done).parts).filter((p) => p.kind === "body" && !before.has(p.ref)).map((p) => p.ref);
  return { ok: true, session: done, fresh };
}
