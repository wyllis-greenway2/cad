// An imported IGES file is slow to read, so its shapes are kept beside it in the project, converted to the kernel's own format (`brep` on the import step, `dec_saved_picture`). The IGES text stays: it is read if the
// converted shapes cannot be.
import type { Kernel } from "../compiler/kernel/adapter.ts";
import { pack } from "./enginefiles.ts";

const done = new Map<string, string | null>(); // (an IGES import's data -> its shapes converted and packed; null while asked, and for one that could not be)

interface Step { type?: string; params?: Record<string, unknown> }
const iges = (step: Step | undefined): string | null => (step?.type === "import" && step.params?.format === "iges" && !step.params.brep ? String(step.params.data ?? "") || null : null);

/** Convert the next IGES import that has no converted shapes yet. For when the kernel has nothing else to do: it is one question at a time. */
export function convertNext(kernel: Kernel, commands: readonly unknown[]): boolean {
  for (const c of commands as readonly { step?: Step }[]) {
    const data = iges(c.step);
    if (data === null || done.has(data)) continue;
    done.set(data, null);
    void Promise.resolve(kernel.exportStep({ params: {}, ops: [{ id: "x_keep", type: "import", data, format: "iges", name: "" }], names: true }, undefined, undefined, "brep")).then((r) => { if (r.ok) done.set(data, pack(new TextDecoder().decode(r.bytes))); });
    return true;
  }
  return false;
}

/** The text of a project with the converted shapes written beside each import that has them. */
export function withBrep(text: string): string {
  if (![...done.values()].some((v) => v)) return text;
  const file = JSON.parse(text) as { commands: { step?: Step }[] };
  let any = false;
  for (const c of file.commands) {
    const data = iges(c.step), brep = data === null ? null : done.get(data);
    if (brep) { c.step!.params = { ...c.step!.params, brep }; any = true; }
  }
  return any ? JSON.stringify(file) : text;
}
